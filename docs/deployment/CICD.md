# CI/CD

Two independent pipelines triggered by path:

- `cockpit-api/**` → "Deploy API" workflow → builds `ghcr.io/marcinparda/cockpit:latest` → SSH deploys to Pi
- `cockpit-app/**` → "Deploy App" workflow → builds per-app images → SSH deploys to Pi
- Manual → "Deploy Extras" workflow → deploys LiteLLM, actual-http-api, Vikunja
- Scheduled (Sunday 3 AM UTC) → "Weekly Backup" workflow → SSH to Pi, runs `backup.sh` → dumps all DBs + data to `~/backups/`
- Scheduled (daily 6 AM UTC) → "Scheduled Type Check" workflow → calls reusable "Validate Types" workflow, which hashes the local `@cockpit-app/api-types` OpenAPI spec against the remote one; on drift, runs `npm run update:types`, force-pushes the regenerated types to `chore/update-api-types` and opens (or reuses) a PR. The push and the PR use the bot's `CI_BOT_PAT` ([secrets](GITHUB_SECRETS.md)). Manually triggerable with a force-update option.
- `ready-for-agent` label, or manual → "Pickup Run" workflow → implements the oldest pickable issue with Claude Code and opens the PR as the bot; chains itself while issues stay pickable ([pickup run](../agents/pickup-run.md)). Deploys nothing.

PR checks: `api-checks.yml` and `app-checks.yml` run on every PR to `master`, with no workflow-level `paths:` filter. In each, a `changes` job ([dorny/paths-filter](https://github.com/dorny/paths-filter)) picks which jobs do work:

- `api-checks.yml`: `cockpit-api/**` → `make check-api` (column guard, ruff, mypy, tests), image smoke test; `deployment-scripts/**` → Redis backup/restore round-trip test; `.github/actions/**` → `make actions-test` (local actions: the Pi SSH config, the pickup run's issue pick and hand-back). When called from "Deploy API" it runs the API jobs only.
- `app-checks.yml`: `cockpit-app/**` → `make check-app` (Prettier, lint, typecheck, test with coverage), then an `nx affected` build; beside it, the **Journey tests** job (below). When called via `workflow_call` both always run.

The check workflows call the same make targets as the local pre-push hook ([quality gate](../standards/global/quality-gate.md)). App Checks passes `BASE`, picked by the local action `.github/actions/pick-affected-base`: on a PR, the merge-base with `master`; via `workflow_call`, the last successful "Deploy App" commit (a deploy's merge-base with `master` is the commit itself).

**Journey tests** (`e2e` job in `app-checks.yml`) runs the Playwright journey tests, both tiers, of every `*-e2e` project affected since `BASE` ([Running Journey Tests](../standards/testing/test-writing.md#running-journey-tests)). When none is affected it stops after listing them. Otherwise it installs Chromium, boots a fresh API stack with `make e2e-stack` (docker compose on the runner, as locally) and runs `make app-e2e-affected`. A failing test is reported as [Running Journey Tests](../standards/testing/test-writing.md#running-journey-tests) describes for CI, and the job then prints the API container's logs. API-only changes don't run it: `cockpit-api/` is not an Nx project, so nothing there makes an `*-e2e` project affected. The job is **not** in `App Checks result`'s `needs`, so a red Journey tests check does not block the merge yet; adding `e2e` to those `needs` makes it required, once Store's suite is stable. No deploy calls App Checks that way: "Deploy App" and "Deploy All Apps" run their own `nx` lint, build and test steps, without the Prettier check; "Deploy API" calls `api-checks.yml`.

Each workflow ends in a `result` job (`API Checks result`, `App Checks result`) that always runs. It fails if any job it needs failed or was cancelled, and passes when they succeeded or were skipped. These two names are the required status checks of the `master` ruleset ([`agents/branch-protection.md`](../agents/branch-protection.md)), so a PR that touches neither area still gets both checks green. Renaming a `result` job means updating `.github/rulesets/master.json`, re-applying it, and updating the names in this file and `branch-protection.md`.

Any workflow that calls `api-checks.yml` or `app-checks.yml` must grant `contents: read` and `pull-requests: read` on the calling job. GitHub checks every nested job's permissions against the caller's when the run starts, even for jobs an `if:` would skip. `changes` requests `pull-requests: read`, and the repo's default token is read-only (`pull-requests: none`). Without the grant, the caller ends in `startup_failure` before any job runs.

Action versions follow [`standards/global/containers.md`](../standards/global/containers.md#same-major-on-node-24-for-github-actions).

Deploy scripts on Pi: `~/deployment-scripts/*.sh`. Env vars passed via `/tmp/deploy.env`.
