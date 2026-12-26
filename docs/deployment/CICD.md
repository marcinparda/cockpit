# CI/CD

Two independent pipelines triggered by path:

- `cockpit-api/**` → "Deploy API" workflow → builds `ghcr.io/marcinparda/cockpit:latest` → SSH deploys to Pi
- `cockpit-app/**` → "Deploy App" workflow → builds per-app images → SSH deploys to Pi
- Manual → "Deploy Extras" workflow → deploys actual, actual-http-api, Vikunja
- Manual → "Deploy Observability" workflow → deploys Grafana, Loki and Alloy ([observability](OBSERVABILITY.md))
- Scheduled (Sunday 3 AM UTC) → "Weekly Backup" workflow → SSH to Pi, runs `backup.sh` → dumps all DBs + data to `~/backups/`
- Scheduled (daily 6 AM UTC) → "Scheduled Type Check" workflow → calls reusable "Validate Types" workflow, which hashes the local `@cockpit-app/api-types` OpenAPI spec against the remote one; on drift, runs `npm run update:types`, force-pushes the regenerated types to `chore/update-api-types` and opens (or reuses) a PR. The push and the PR use the bot's `CI_BOT_PAT` ([secrets](GITHUB_SECRETS.md)). Manually triggerable with a force-update option.
- `ready-for-agent` label, issue closed, every 3 hours (sweep), or manual → "Pickup Run" workflow → implements the oldest pickable issue with Claude Code and opens the PR as the bot; chains itself while issues stay pickable, also past a failure the issue caused ([pickup run](../agents/pickup-run.md)). Deploys nothing.
- Push to `master`, PR opened, reopened or marked ready (`pull_request_target`), every 3 hours (sweep) or manual → "Resolve Conflicts" workflow → finds the open PRs that conflict with `master` (no Claude, no PR code run) and, per conflicting PR, has Claude Code merge `master` into its branch and push the merge as the bot. Deploys nothing ([resolve conflicts](../agents/resolve-conflicts.md)).
- Issue closed → "Close Finished Spec" workflow → when the closed issue's parent is an open `spec` with every ticket closed, closes it or marks it `needs-triage`. No Claude, deploys nothing ([specs and tickets](../agents/issue-tracker.md#specs-and-tickets)).
- Scheduled (Mondays 05:17 UTC) or manual → "Architecture Audit" workflow → opens or updates the rolling "Architecture drift" issue. Deploys nothing ([architecture audit](../agents/architecture-audit.md)).
- Scheduled (Mondays 05:43 UTC) or manual → "Weekly Follow-up Triage" workflow → marks settled follow-ups of merged PRs and opens a `needs-triage` issue for the rest. Deploys nothing ([weekly follow-up triage](../agents/weekly-followup-triage.md)).

PR checks: `api-checks.yml` and `app-checks.yml` run on every PR to `master`, with no workflow-level `paths:` filter. In each, a `changes` job ([dorny/paths-filter](https://github.com/dorny/paths-filter)) picks which jobs do work:

- `api-checks.yml`: `cockpit-api/**` → `make check-api` (column guard, ruff, mypy, tests), image smoke test; `deployment-scripts/**` → Redis backup/restore round-trip test; `.github/actions/**` or `.github/workflows/**` → `make actions-test` (local actions: the Pi SSH config, the pickup run's issue pick and hand-back, the spec-closing decision, Deploy All Apps' App list; and the workflow guard that every job reading a deploy secret declares the `production` environment). When called from "Deploy API" it runs the API jobs only.
- `app-checks.yml`: `cockpit-app/**` → `make check-app` (Prettier, lint, typecheck, test with coverage, knip), then an `nx affected` build; `cockpit-app/**` or `cockpit-api/**` → the **Journey tests** job (below). When called via `workflow_call` both always run.

- `standards-checks.yml`: every PR, with no `changes` job → `make standards-check` (the gate's own tests, then every script in `scripts/standards-checks/`), after installing gitleaks and editorconfig-checker (shellcheck ships with the runner image). It is not a `result` job: its single job, `Standards checks`, is itself a required check of the `master` ruleset (no `changes` job, so it always reports).

`reservations-demo-checks.yml` is the exception: it has a workflow-level `paths:` filter (`reservations-demo/**` and itself), runs `make check-reservations-demo` (it boots the demo's Docker stack on the runner), and is not a required check. The demo is never deployed ([ADR 0013](../adr/0013-reservations-demo-is-a-separate-undeployed-project.md)).

- `observability-checks.yml`: only when `observability/**`, its smoke test script or the workflow change → `make observability-smoke-test` ([observability](OBSERVABILITY.md#smoke-test)). It has no `result` job and is not required.

The check workflows call the same make targets as the local pre-push hook ([quality gate](../standards/global/quality-gate.md)). App Checks passes `BASE`, picked by the local action `.github/actions/pick-affected-base`: on a PR, the merge-base with `master`; via `workflow_call`, the last successful "Deploy App" commit (a deploy's merge-base with `master` is the commit itself). No deploy calls App Checks that way: "Deploy App" and "Deploy All Apps" run their own `nx` lint, build and test steps, without the Prettier check; "Deploy API" calls `api-checks.yml`.

**Journey tests** (`e2e` job in `app-checks.yml`) runs the Playwright journey tests, both tiers ([Running Journey Tests](../standards/testing/test-writing.md#running-journey-tests)), of as few `*-e2e` projects as the change needs. It runs the union of two sets:

- **From `cockpit-app/` changes:** the `*-e2e` projects `nx affected` picks since `BASE`. A project's `implicitDependencies` (e.g. `store-e2e` on `store` and `login`) and the libs its Apps import make it affected.
- **From `cockpit-api/` changes:** Nx can't see `cockpit-api/`, so `scripts/e2e-projects-for-api.sh` adds them. A change to a path every journey runs on (the `SHARED` list in the script: the API's app shell, `core/`, `common/`, authentication, authorization, users, migrations, and the Dockerfile, dependencies, compose files and Makefile that build the stack) needs every `*-e2e` project. Otherwise a project is needed when a path in the API map (`metadata.apiPaths`, [API map](../standards/frontend/architecture.md#ui-and-feature-libraries)) of an App in its `implicitDependencies` changed. Store declares `cockpit-api/src/services/redis_store` and `cockpit-api/scripts/seed_redis_store.py`, Login declares none, and `store-e2e` tests both, so a Vikunja or Actual change runs no journey tests, and a Store service change runs only Store's.

`parda-me-e2e` needs no stack (it serves the prerendered site from nginx in Docker), but it gets one anyway when it runs alongside others.

parda-me renders Mermaid diagrams in a headless Chromium when it builds and in its data-access tests. The `checks` job and Deploy App install Chromium (`npx playwright install --with-deps chromium`) before testing and building, through the local action `.github/actions/setup-mermaid-chromium`, only when a `parda-me` project is affected (its `base` input). Deploy All Apps' per-App jobs call it with `project` instead: Chromium is installed when that project's focused Nx graph (`nx graph --focus`) holds a `parda-me` project. The Pickup Run installs it unconditionally, before Claude starts. Locally, building or testing parda-me needs the same `npx playwright install chromium`.

When the union is empty the job stops after listing it. Otherwise it installs Chromium, boots a fresh API stack with `make e2e-stack` (docker compose on the runner, as locally) and runs the projects with `nx run-many -t e2e`, one at a time. A failing test is reported as that section describes for CI, and the job then prints the API container's logs. The job is **not** in `App Checks result`'s `needs`, so a red Journey tests check does not block the merge yet; adding `e2e` to those `needs` makes it required, once Store's suite is stable.

Each workflow ends in a `result` job (`API Checks result`, `App Checks result`) that always runs. It fails if any job it needs failed or was cancelled, and passes when they succeeded or were skipped. These two names, with `Standards checks`, are the required status checks of the `master` ruleset ([`agents/branch-protection.md`](../agents/branch-protection.md)), so a PR that touches neither area still gets both checks green. Renaming a `result` job means updating `.github/rulesets/master.json`, re-applying it, and updating the names in this file and `branch-protection.md`.

Any workflow that calls `api-checks.yml` or `app-checks.yml` must grant `contents: read` and `pull-requests: read` on the calling job. GitHub checks every nested job's permissions against the caller's when the run starts, even for jobs an `if:` would skip. `changes` requests `pull-requests: read`, and the repo's default token is read-only (`pull-requests: none`). Without the grant, the caller ends in `startup_failure` before any job runs.

Every job that reads a deploy or production secret declares `environment: production`: the Pi job of "Deploy API to Production", "Deploy Extras", "Deploy Observability" and "Weekly Backup", and the job inside the reusable `app-deploy-to-production.yml` that "Deploy App" and "Deploy All Apps" call. The environment allows only `master`, so a run of these on another branch, by push or `workflow_dispatch`, is refused before its first step. "Deploy API to Production" runs on `workflow_run`, whose ref is `master`, and the Weekly Backup's schedule runs on `master` too. The PR checks read none of these secrets ([secrets](GITHUB_SECRETS.md)).

Action versions follow [`standards/global/containers.md`](../standards/global/containers.md#same-major-on-node-24-for-github-actions).

Deploy scripts on Pi: `~/deployment-scripts/*.sh`. Env vars passed via `/tmp/deploy.env`.
