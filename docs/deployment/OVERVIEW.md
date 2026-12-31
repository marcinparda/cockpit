# Deployment Overview

End-to-end explanation of how code gets from `git push` to running containers on Raspberry Pi.

---

## Architecture Summary

```
Developer pushes to master
        │
        ├─ cockpit-api/** changed ──► "Deploy API" workflow
        │                                    │
        │                                    ▼
        │                           Builds arm64 Docker image
        │                           Pushes to ghcr.io/marcinparda/cockpit:latest
        │                                    │
        │                                    ▼
        │                           "Deploy API to Production" workflow (triggered by above)
        │                                    │
        └─ cockpit-app/** changed ──► "Deploy App" workflow
                                            │
                                            ▼
                                   Builds per-app arm64 images
                                   Pushes to ghcr.io/marcinparda/cockpit-{app}:latest
                                            │
                                            ▼
                                   "Deploy App to Production" (reusable workflow)
                                            │
                            ───────────────┘
                            │
                            ▼
                   SSH via Cloudflare Tunnel
                   Copy deployment-scripts/*.sh to Pi
                   run-pi-deploy action: write secrets to ~/.deploy/<run>.env
                   Run deploy-*.sh on Pi (nohup background, one at a time under a lock)
                   Poll ~/.deploy/<run>.exit for result
                            │
                            ▼
                   Containers running on Raspberry Pi
```

---

## Pipeline Breakdown

### Pipeline 1: API (`cockpit-api/**`)

**Trigger:** push to `master` with changes in `cockpit-api/`

**Step 1 — `api-deploy.yml` (Deploy API)**
1. Runs `api-checks.yml` (`make check-api`: ruff, mypy, tests; plus a smoke test of the `production` image) as a prerequisite job
2. Builds `ghcr.io/marcinparda/cockpit:latest` targeting the `production` stage in `cockpit-api/Dockerfile`
3. Pushes to GitHub Container Registry (GHCR) for `linux/arm64` (Pi's architecture)
4. Tags: `latest`, `master`, `sha-<commit>`

**Step 2 — `api-deploy-to-production.yml` (Deploy API to Production)**
- Triggers automatically when "Deploy API" workflow completes successfully on `master`
- Can also be triggered manually via `workflow_dispatch`

### Pipeline 2: Apps (`cockpit-app/**`)

**Trigger:** push to `master` with changes in `cockpit-app/`

**`app-deploy.yml` (Deploy App)** — single workflow, two jobs:

**Job 1 — `build-test-and-push`:**
1. Finds the last successful run SHA → uses Nx `affected` to only build/test/lint/typecheck changed apps
2. Builds changed apps, pushes per-app images: `ghcr.io/marcinparda/cockpit-{login,cockpit,cv,store,habits,meeple,year-goals,parda-me,storybook}:latest`
3. Only pushes Docker image if `dist/apps/{name}/` was produced by the build

**Job 2 — `deploy-to-raspberry`:**
- Calls reusable workflow `app-deploy-to-production.yml` after build job succeeds

**`app-deploy-all.yml` (Deploy All Apps)** — manual-only variant, no `affected` logic:
- Job `list-apps` reads the port map in `deployment-scripts/deploy-apps.sh` (`declare -A apps=(...)`, what runs on the Pi) into a matrix of images, through the local action `.github/actions/list-deployed-apps`. Adding an App to the port map is enough for this workflow to build it; an entry with no `cockpit-app/apps/<app>/Dockerfile` fails the listing, unless it is a non-App image listed in the script's `NON_APP_IMAGES` (Storybook).
- Job `build-test-and-push` runs once per image, in parallel: lints, builds and tests the App's Nx project (Storybook: `react-ui:build-storybook`), installs Chromium first when the project's Nx graph holds a `parda-me` project, then pushes `ghcr.io/marcinparda/cockpit-<image>:latest` and `:<sha>`. Each image has its own Buildx cache scope.
- `deploy-to-raspberry` runs only after every matrix job succeeds.

### Pipeline 3: Extras (manual only)

**`deploy-extras.yml`** — `workflow_dispatch` only, deploys:
- actual (Actual Budget server)
- actual-http-api (Actual Budget HTTP wrapper)
- Vikunja (task management)

### Pipeline 4: Observability (manual only)

**`deploy-observability.yml`** — `workflow_dispatch` only, deploys Grafana, Loki, Prometheus, Tempo and Alloy with `deploy-observability.sh`. Details and manual steps: [`OBSERVABILITY.md`](OBSERVABILITY.md).

---

## How the Production Deploy Works

Every "deploy to production" workflow (API, App, Extras, Observability) follows the same pattern:

### 1. SSH via Cloudflare Tunnel

GitHub Actions cannot reach the Pi directly. SSH goes through Cloudflare Access:

```
GitHub Actions Runner
  → one step, .github/actions/setup-pi-ssh:
      installs a pinned, SHA256-checked cloudflared (.github/actions/setup-cloudflared)
      writes the SSH key and config:
        ProxyCommand = cloudflared access ssh --hostname <tunnel-domain>
        host key checked strictly against the pinned key
  → connects to Pi as $RASPBERRY_PI_USERNAME
```

Secrets used: `RASPBERRY_PI_SSH_KEY`, `RASPBERRY_PI_USERNAME`, `CLOUDFLARE_TUNNEL_DOMAIN`

The Pi's ED25519 host public key is committed in `.github/actions/setup-pi-ssh/known_hosts` under the alias `raspberry-pi`, so the tunnel domain stays a secret. The generated config sets `HostKeyAlias raspberry-pi`, `UserKnownHostsFile` to that file and `StrictHostKeyChecking yes`: a host that presents any other key fails `ssh`/`scp` with "Host key verification failed" and the job fails before any secret is sent.

**Rotating the pinned key.** After a reinstall or host key regeneration on the Pi, every Pi workflow fails with "Host key verification failed" until the file is updated. On the Pi, check the new key's fingerprint with `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. Then replace the line in `known_hosts` with `raspberry-pi` followed by the first two fields of that `.pub` file (`ssh-ed25519 AAAA...`), with no comment field. Confirm `ssh-keygen -lf .github/actions/setup-pi-ssh/known_hosts` prints the same fingerprint, update `PINNED_LINE` and `PINNED_FINGERPRINT` in `.github/actions/tests/test_setup_pi_ssh.py` to the new line and fingerprint, and run `make actions-test`.

### 2. Copy Deployment Scripts

```bash
scp deployment-scripts/*.sh pi:~/deployment-scripts/
```

All scripts from `deployment-scripts/` in the repo are copied to the Pi before each deploy. This keeps the scripts version-controlled and always in sync with the repo state at deploy time.

### 3. Run the Deploy with `run-pi-deploy`

The API, App, Extras and Observability deploy workflows all run their script through one local action, `.github/actions/run-pi-deploy` (inputs `host`, `script`, `variables`), after `setup-pi-ssh`. The calling step passes each value in its own `env:` and names them in `variables`, so no value is an input or printed. The action does the rest:

1. Writes `export NAME=<value>` lines, each value quoted with `printf %q` so any character (`'`, `"`, `$`, backticks, `\`, spaces, newlines) reaches the script unchanged, to a private file on the runner and copies it to `~/.deploy/<run id>.env` on the Pi (`~/.deploy` is mode 700, the file 600). Both copies are removed when no longer needed, on failure too.
2. Launches the script detached (`nohup`) so an SSH disconnect doesn't kill it. It waits for the lock, runs the script with the env file's variables, and writes its output to `<run id>.log` and its exit code to `<run id>.exit`.
3. Polls every 10 seconds for up to 30 minutes, lock wait included. A failed poll is retried.

Every run has its own `<run id>.{env,state,log,exit}` files, so a run reads only its own result. Files of a run that never finished are deleted by the next deploy once they are two days old.

**The lock.** Deploys run one at a time on the Pi: `flock` on `~/.deploy/lock`. A deploy that finds it taken waits (state `waiting`) and then runs; none is dropped. The lock is released when the deploy ends, also when its script fails or is killed. A GitHub `concurrency` group is not used: it keeps one pending run and cancels the others.

- `done:0` → success
- `done:<non-zero>` → failure (prints last 50 lines of the run's log)
- Timeout → workflow fails, naming whether the deploy was still waiting for the lock or running

---

## Deployment Scripts

Located in `deployment-scripts/` in the repo root, copied to `~/deployment-scripts/` on Pi at deploy time.

### `deploy-api.sh`

Deploys the full API stack. Steps:
1. Validates all required env vars are set (fails fast if any missing)
2. `docker login` to GHCR using `GITHUB_TOKEN` / `GITHUB_ACTOR`
3. Tags current `cockpit:latest` as `cockpit:previous` (rollback target)
4. Pulls `ghcr.io/marcinparda/cockpit:latest`
5. Removes existing `cockpit_api_prod`, `cockpit_redis_prod`, `cockpit_db_prod` containers
6. Creates `cockpit_network_prod` Docker network (idempotent)
7. Creates named volumes for Postgres and Redis data (idempotent)
8. Starts Redis (plain `redis` Alpine, see [`containers.md`](../standards/global/containers.md)) with password, append-only persistence; first chowns the data volume to the `redis` user, since the image entrypoint skips that when the volume holds unexpected files (see `deploy-api.sh`)
9. Starts PostgreSQL 15, waits for health check to pass
10. Starts API container with all env vars injected (secrets from the env file, plus the non-secret `TILE_URLS` Dashboard Tile URL map (JSON) written in the script itself), mounts:
    - `$BRAIN_NOTES_PATH` (brain notes directory on Pi filesystem)
    - The image runs as its non-root app user ([`containers.md`](../standards/global/containers.md)), so `$BRAIN_NOTES_PATH` must be owned by that user's UID/GID. If any folder or Note the Brain writes isn't writable, startup fails with `vault_not_writable` (listing the paths in `docker logs`) and the health check below fails the deploy.
    - `$MEEPLE_RECORDINGS_PATH` (the Meeple Narrator's audio files; optional, default `~/meeple/recordings`; the workflows do not pass it). The script creates the folder and chowns it to the app user, so the recordings survive a redeploy. Backed up by `backup.sh`.
11. Connects `cockpit_api_prod` to `vikunja_default` and `actual_network` (cross-network service discovery)
12. Polls `http://localhost:8000/health` up to 30 times (3s intervals)
13. Verifies all three containers are running

**Rollback:** if something fails, the `:previous` tag is available to manually re-run with the old image.

### `deploy-apps.sh`

Deploys frontend apps. Steps (for each app in its `apps` map: `login`, `cockpit`, `cv`, `store`, `storybook`, `habits`, `meeple`, `year-goals`, `parda-me`):
1. Tags current `:latest` as `:previous` (rollback target)
2. Pulls `ghcr.io/marcinparda/cockpit-{app}:latest`
3. Stops and removes existing container
4. Runs new container on its port (4200–4210, [production stack](PRODUCTION_STACK.md)), serving on port 80 inside
5. Health checks `http://localhost:{port}/` up to 30 times (3s intervals)
6. **Auto-rollback:** if health check fails, restarts from `:previous` image
7. Prunes old images after all apps deploy

### `deploy-extras.sh`

Orchestrator — calls the sub-scripts in sequence:
```bash
deploy-actual-server.sh → deploy-actual.sh → deploy-vikunja.sh
```

### `deploy-actual-server.sh`

Deploys Actual Budget server:
- Creates `actual_network` Docker network and `actual_data` volume
- Runs `actualbudget/actual-server:latest` (container name `actual`) on port 5006, attached to `actual_network`
- Sets server login password non-interactively from `ACTUAL_SERVER_PASSWORD` via internal reset-password script

### `deploy-actual.sh`

Deploys Actual Budget HTTP API wrapper:
- Creates `actual_network` Docker network (if not already created)
- Connects `actual` container (Actual Budget server) to `actual_network`
- Runs `jhonderson/actual-http-api:latest` on port 5007
- Connects to both `actual_network` and `cockpit_network_prod` (so API can reach it)

### `deploy-vikunja.sh`

Deploys Vikunja task management stack:
- Creates `vikunja_default` Docker network
- Starts MariaDB 10 with bind-mount at `~/vikunja/db`
- Waits for MariaDB ready (`mysqladmin ping`)
- Starts Vikunja on port 3456 with bind-mount at `~/vikunja/files`

### `backup.sh`

Weekly backup of all databases and data. Triggered by `scheduled-backup.yml` (cron: Sunday 3 AM UTC). Steps:
1. PostgreSQL full dump (`pg_dumpall`) → `~/backups/postgres_<date>.sql.gz`
2. Redis snapshot (`BGSAVE` + copy `.rdb`) → `~/backups/redis_<date>.rdb.gz`
3. Vikunja MariaDB dump (`mysqldump`) → `~/backups/vikunja_db_<date>.sql.gz`
4. Vikunja files archive → `~/backups/vikunja_files_<date>.tar.gz`
5. Brain notes archive → `~/backups/brain_notes_<date>.tar.gz`
6. Meeple recordings archive → `~/backups/meeple_recordings_<date>.tar.gz`
7. Deletes backups older than 28 days

Required env vars: `DB_USER`, `DB_PASSWORD`, `REDIS_PASSWORD`, `VIKUNJA_DB_USER`, `VIKUNJA_DB_PASSWORD`, `VIKUNJA_DB_NAME`, `BRAIN_NOTES_PATH` (optional: `MEEPLE_RECORDINGS_PATH`)

### `restore.sh`

Restores a single service from its latest backup. Interactive — prompts for confirmation before overwriting.

Usage: `~/deployment-scripts/restore.sh <service>`

Services: `postgres`, `redis`, `vikunja-db`, `vikunja-files`, `brain`, `meeple-recordings`

Required env vars: same as `backup.sh` (only the vars relevant to the chosen service).

How `redis` rebuilds the AOF from the backup: [Restore Procedure](../standards/backend/operations.md#restore-procedure).

---

## Docker Network Topology

```
cockpit_network_prod
├── cockpit_api_prod  (port 8000)
├── cockpit_redis_prod
└── actual-http-api   (port 5007)
        │
        └── also on actual_network
                └── actual (Actual Budget server)

vikunja_default
├── vikunja           (port 3456)
└── vikunja-db        (MariaDB, internal)

cockpit_api_prod is also connected to:
├── vikunja_default   (to reach vikunja:3456)
└── actual_network    (to reach actual-http-api:5007)

Frontend apps (no network — standalone):
├── login     (port 4202)
├── cockpit   (port 4203)
├── cv        (port 4204)
├── store     (port 4205)
├── storybook (port 4207)
├── habits    (port 4208)
├── meeple    (port 4209)
├── year-goals (port 4210)
└── parda-me  (port 4200)
```

---

## Data Persistence

| What | How |
|---|---|
| PostgreSQL data | Docker volume `cockpit-api_cockpit_postgres_data_prod` |
| Redis data | Docker volume `cockpit-api_cockpit_redis_data_prod` |
| Vikunja DB | Bind mount `~/vikunja/db` |
| Vikunja file attachments | Bind mount `~/vikunja/files` |
| Actual server data | Docker volume `actual_data` |
| Actual HTTP API data | Docker volume `actual_http_api_data` |
| Brain notes | Bind mount at `$BRAIN_NOTES_PATH` (Pi filesystem path) |
| Meeple recordings | Bind mount at `$MEEPLE_RECORDINGS_PATH` (default `~/meeple/recordings`) |

---

## Related Files

| File | Purpose |
|---|---|
| [PRODUCTION_STACK.md](PRODUCTION_STACK.md) | Container list, ports, images |
| [CICD.md](CICD.md) | Pipeline quick-reference |
| [GITHUB_SECRETS.md](GITHUB_SECRETS.md) | All required GitHub secrets |
| `.github/workflows/api-deploy.yml` | Build + push API image |
| `.github/workflows/api-deploy-to-production.yml` | SSH deploy API to Pi |
| `.github/workflows/app-deploy.yml` | Build + push app images (affected only) |
| `.github/workflows/app-deploy-all.yml` | Build + push all apps (manual) |
| `.github/workflows/app-deploy-to-production.yml` | Reusable SSH deploy for apps |
| `.github/workflows/deploy-extras.yml` | Manual deploy of extras |
| `deployment-scripts/deploy-api.sh` | Run on Pi: full API stack |
| `deployment-scripts/deploy-apps.sh` | Run on Pi: all frontend apps |
| `deployment-scripts/deploy-extras.sh` | Run on Pi: extras orchestrator |
| `deployment-scripts/deploy-observability.sh` | Run on Pi: Grafana, Loki, Prometheus, Tempo, Alloy |
| `deployment-scripts/deploy-actual-server.sh` | Run on Pi: Actual Budget server |
| `deployment-scripts/deploy-actual.sh` | Run on Pi: Actual HTTP API |
| `deployment-scripts/deploy-vikunja.sh` | Run on Pi: Vikunja + MariaDB |
| `deployment-scripts/backup.sh` | Run on Pi: weekly backup of all DBs and data |
| `deployment-scripts/restore.sh` | Run on Pi: restore a single service from latest backup |
| `.github/workflows/scheduled-backup.yml` | Weekly cron: SSH to Pi and run backup |
