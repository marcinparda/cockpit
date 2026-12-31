## Container and Deployment Standards

### Multi-Stage Docker Build for Python API
Enforced by: script (containers)

One `cockpit-api/Dockerfile` with two targets: `production` (default, `--only main`, built by CI) and `dev` (all groups, for `docker-compose.dev.yml`). Builder installs pinned Poetry + deps from committed `poetry.lock` (no `poetry lock` at build time); runtime copies only venv + code. Source: `cockpit-api/Dockerfile`.

### API Container Runs as Non-Root Vault Owner
Enforced by: review

Both API targets run as user `cockpit`, UID/GID `1000:1003` (`APP_UID`/`APP_GID` build args in the runtime stage — the one place it is stated). It matches the owner of the Vault (`$BRAIN_NOTES_PATH`) on the Pi, so Notes, `.index/` and `.trash/` stay writable by the app and by Syncthing (same user). `/app` and the venv stay root-owned and read-only; only the Vault mount is written. At startup the API walks the Vault and refuses to start (`vault_not_writable`, naming the paths) if any folder, Note, `.trash/` or `.index/` entry isn't writable, so the deploy health check fails. `cockpit-api/scripts/smoke-test-image.sh` checks this and runs in `api-checks.yml`. Source: `cockpit-api/Dockerfile`.

### `.dockerignore` Keeps Non-Runtime Files Out
Enforced by: script (containers)

API context excludes tests, caches, local data dirs and docs. `cockpit-app` context is an allowlist (`dist/apps`, Storybook output, nginx configs) — images copy nothing else. Source: both `.dockerignore` files.

### Pin Base Image Versions
Enforced by: script (containers)

Use a pinned minor tag, never `:latest` or bare major: `python:3.12-slim`, `nginx:1.30-alpine`, `postgres:15.20-alpine`, `redis:8.12-alpine`, `grafana/alloy:v1.5.1`. Exempt for now: `deploy-extras.sh` services and dev-only `pgadmin`. Source: `cockpit-api/Dockerfile`, `deployment-scripts/deploy-api.sh`, `deployment-scripts/deploy-observability.sh`, `observability/docker-compose.yml`.

### Redis Is Plain `redis` (JSON in Core)
Enforced by: script (containers)

API uses only RedisJSON, which Redis 8 ships in core — run official `redis` Alpine, not `redis-stack-server`. Data dir `/data`. Source: `deployment-scripts/deploy-api.sh`.

### Nginx Alpine for Frontend Apps
Enforced by: script (containers)

Frontend images serve static build output from pinned `nginx` Alpine (tag above). Source: `cockpit-app/apps/cockpit/Dockerfile`.

### `linux/arm64` Docker Target
Enforced by: script (containers)

All Docker images must target `linux/arm64` for deployment on Raspberry Pi. Source: `docs/standards/frontend/architecture.md`.

### Independent Container Per App
Enforced by: audit

Each frontend app and the API deploy as separate Docker containers. In prod they run via plain `docker run` from `deployment-scripts/` (no compose); compose files are for local dev. Source: `docs/deployment/PRODUCTION_STACK.md`.

### Every Production Container Sets `--memory`
Enforced by: script (containers)

Each long-running prod `docker run -d` in `deployment-scripts/` passes a hard `--memory` limit, about 2× the container's measured usage, including rollback runs. The Pi has 3.7 GiB RAM, so an uncapped container can starve the rest. Record the limit in the table in `docs/deployment/PRODUCTION_STACK.md`. One-off helpers (`docker run --rm`, backup/restore loaders, test scripts) need none. Source: `deployment-scripts/deploy-*.sh`.

### SPA Nginx `try_files` Fallback
Enforced by: script (containers)

Frontend nginx config must include `try_files $uri $uri/ /index.html` for SPA client-side routing. Source: `docs/standards/frontend/architecture.md`. Exception: a prerendered App (`parda-me`, [ADR 0010](../../adr/0010-parda-me-prerendered-react-router.md)) uses `try_files $uri $uri/index.html =404` and serves React Router's `__spa-fallback.html` as its 404 page.

### `nx affected` for CI Builds
Enforced by: review

CI uses `nx affected` to detect changed apps and only rebuild those. Source: `docs/standards/frontend/architecture.md`.

### Same Major on Node 24 for GitHub Actions
Enforced by: script (workflows)

Reference each action at the same major in every workflow. When bumping, move to the latest major, and only to one whose `action.yml` declares `runs.using: node24` (or `composite`/`docker`): `curl -s https://raw.githubusercontent.com/<owner>/<action>/<tag>/action.yml | grep using:`. Source: `.github/workflows/`.

### Pinned `cloudflared` in One Local Action
Enforced by: review

`cloudflared` comes from `./.github/actions/setup-cloudflared`, which workflows don't call directly: `setup-pi-ssh` runs it as its first step (below). The action downloads one pinned `cloudflared-linux-amd64` release from `cloudflare/cloudflared` and fails the job if its SHA256 doesn't match. It supports only Linux x86-64 runners. To bump, change `CLOUDFLARED_VERSION` and `CLOUDFLARED_SHA256` in its `action.yml`, taking the `cloudflared-linux-amd64` line under "SHA256 Checksums" in that release's notes. Source: `.github/actions/setup-cloudflared/`.

### Deploy Secrets Only Through the `production` Environment
Enforced by: review

A job that reads a deploy or production secret declares `environment: production`, the master-only environment that holds them ([secrets](../../deployment/GITHUB_SECRETS.md)). A `uses:` job can't declare one: it passes the secrets by name (never `secrets: inherit`), and the called workflow's job declares the environment. A new deploy secret goes in the environment and in `PRODUCTION_SECRETS` in `scripts/production-environment-wizard.sh`. `make actions-test` checks all of this (`.github/workflows/tests/`), and API Checks runs it on every PR that touches `.github/workflows/**`.

### SSH to the Pi Through One Local Action, Host Key Pinned
Enforced by: review

Workflows that SSH into the Pi use one step, `uses: ./.github/actions/setup-pi-ssh` (inputs `host`, `user`, `ssh-key` from the `CLOUDFLARE_TUNNEL_DOMAIN`, `RASPBERRY_PI_USERNAME` and `RASPBERRY_PI_SSH_KEY` secrets), after `actions/checkout`: a local action needs the repo on disk. It installs `cloudflared` through `setup-cloudflared`, then writes the SSH key and config. Never write `~/.ssh/config` inline and never set `StrictHostKeyChecking no`: the action pins the Pi's host key in its committed `known_hosts` under `HostKeyAlias raspberry-pi` and checks it strictly. Change SSH options in `write-ssh-config.sh` only; `make actions-test` checks the effective config with `ssh -G`, and API Checks runs it on every PR that touches `.github/actions/**` or `.github/workflows/**`. Rotating the key: [deployment overview](../../deployment/OVERVIEW.md#1-ssh-via-cloudflare-tunnel). Source: `.github/actions/setup-pi-ssh/`.

### Deploy Scripts Run on the Pi Through One Local Action, One at a Time
Enforced by: review

Workflows that run a deploy script on the Pi use `uses: ./.github/actions/run-pi-deploy` after `setup-pi-ssh`, and keep no env-file, launch or polling steps of their own. Inputs: `host`, `script` (relative to the Pi home) and `variables` (names); the step passes each value in its own `env:`, never as an input. The action quotes every value with `printf %q`, gives each run its own env, log and exit files in `~/.deploy/` (owner-only, removed afterwards), and runs deploys one at a time under an `flock` lock on the Pi, so a concurrent deploy waits instead of mixing secrets or results. Never use a GitHub `concurrency` group for this: it cancels all but one pending run. Every `ssh` and `scp` in it sets `ConnectTimeout` and a keepalive, so a hung tunnel can't outlast the 30-minute wait. `make actions-test` runs the script against fake `ssh` and `scp`. Source: `.github/actions/run-pi-deploy/`.
