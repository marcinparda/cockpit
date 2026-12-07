# CI/CD

Two independent pipelines triggered by path:

- `cockpit-api/**` → "Deploy API" workflow → builds `ghcr.io/marcinparda/cockpit:latest` → SSH deploys to Pi
- `cockpit-app/**` → "Deploy App" workflow → builds per-app images → SSH deploys to Pi
- Manual → "Deploy Extras" workflow → deploys LiteLLM, actual-http-api, Vikunja
- Scheduled (Sunday 3 AM UTC) → "Weekly Backup" workflow → SSH to Pi, runs `backup.sh` → dumps all DBs + data to `~/backups/`
- Scheduled (daily 6 AM UTC) → "Scheduled Type Check" workflow → calls reusable "Validate Types" workflow, which hashes the local `@cockpit-app/api-types` OpenAPI spec against the remote one; on drift, runs `npm run update:types`, force-pushes the regenerated types to `chore/update-api-types` and opens (or reuses) a PR. The push and the PR use the bot's `BOT_TOKEN` ([secrets](GITHUB_SECRETS.md)), not `GITHUB_TOKEN`, so the required checks run on that PR. Manually triggerable with a force-update option.

PR checks: `api-checks.yml` and `app-checks.yml` run on every PR to `master`, with no workflow-level `paths:` filter. In each, a `changes` job ([dorny/paths-filter](https://github.com/dorny/paths-filter)) picks which jobs do work:

- `api-checks.yml`: `cockpit-api/**` → mypy type check, API tests, image smoke test; `deployment-scripts/**` → Redis backup/restore round-trip test. When called from "Deploy API" it runs the API jobs only.
- `app-checks.yml`: `cockpit-app/**` → `nx affected` lint, typecheck, build, test. When called via `workflow_call` it always runs.

Each workflow ends in a `result` job (`API Checks result`, `App Checks result`) that always runs. It fails if any job it needs failed or was cancelled, and passes when they succeeded or were skipped. These two names are the required status checks of the `master` ruleset ([`agents/branch-protection.md`](../agents/branch-protection.md)), so a PR that touches neither area still gets both checks green. Renaming a `result` job means updating `.github/rulesets/master.json`, re-applying it, and updating the names in this file and `branch-protection.md`.

Any workflow that calls `api-checks.yml` or `app-checks.yml` must grant `contents: read` and `pull-requests: read` on the calling job. GitHub checks every nested job's permissions against the caller's when the run starts, even for jobs an `if:` would skip. `changes` requests `pull-requests: read`, and the repo's default token is read-only (`pull-requests: none`). Without the grant, the caller ends in `startup_failure` before any job runs.

Action versions follow [`standards/global/containers.md`](../standards/global/containers.md#same-major-on-node-24-for-github-actions).

Deploy scripts on Pi: `~/deployment-scripts/*.sh`. Env vars passed via `/tmp/deploy.env`.
