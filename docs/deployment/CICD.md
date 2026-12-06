# CI/CD

Two independent pipelines triggered by path:

- `cockpit-api/**` → "Deploy API" workflow → builds `ghcr.io/marcinparda/cockpit:latest` → SSH deploys to Pi
- `cockpit-app/**` → "Deploy App" workflow → builds per-app images → SSH deploys to Pi
- Manual → "Deploy Extras" workflow → deploys LiteLLM, actual-http-api, Vikunja
- Scheduled (Sunday 3 AM UTC) → "Weekly Backup" workflow → SSH to Pi, runs `backup.sh` → dumps all DBs + data to `~/backups/`
- Scheduled (daily 6 AM UTC) → "Scheduled Type Check" workflow → calls reusable "Validate Types" workflow, which hashes the local `@cockpit-app/api-types` OpenAPI spec against the remote one; on drift, opens a PR that runs `npm run update:types` and commits the regenerated types. Manually triggerable with a force-update option.

PR checks: `api-checks.yml` runs on PRs touching `cockpit-api/**` (mypy type check, API tests, image smoke test) or `deployment-scripts/**` (Redis backup/restore round-trip test); a `changes` job picks which jobs run. When called from "Deploy API" it runs the API jobs only.

Any workflow that calls `api-checks.yml` must grant `contents: read` and `pull-requests: read` on the calling job. GitHub checks every nested job's permissions against the caller's when the run starts, even for jobs an `if:` would skip. `changes` requests `pull-requests: read`, and the repo's default token is read-only (`pull-requests: none`). Without the grant, the caller ends in `startup_failure` before any job runs.

Action versions: reference each action at the same major in every workflow, and only at majors whose `action.yml` declares `runs.using: node24` (or `composite`/`docker`). Check with `curl -s https://raw.githubusercontent.com/<owner>/<action>/<tag>/action.yml | grep using:`. `AnimMouse/setup-cloudflared` is the known exception: it wraps `actions/cache@v4` internally (#239).

Deploy scripts on Pi: `~/deployment-scripts/*.sh`. Env vars passed via `/tmp/deploy.env`.
