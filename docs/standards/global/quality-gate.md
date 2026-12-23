## Quality Gate

Formatting, lint, typecheck and tests are enforced by tooling, not by instructions to agents or people. This file is the one description of the gate; other docs link here. Decision record: [`adr/0006-quality-gate-enforced-by-hooks.md`](../../adr/0006-quality-gate-enforced-by-hooks.md).

### `make check` Is the Gate
Enforced by: test (scripts/tests/test_quality_gate.py)

`make check` (root `Makefile`) runs the checks of each project that changed and skips the others with one line, then `make standards-check`, which always runs. It exits 0 when nothing changed and the standards checks pass, and non-zero with the tool's own output on any failure.

- **Changed** means changed since `BASE`: committed since the merge-base with `origin/master`, uncommitted, or untracked and not ignored. Override with `make check BASE=<ref>`. A clone without `origin/master` fails with `git fetch origin master` as the fix.
- **`make check-api`**: `ruff format --check`, `ruff check`, `mypy src`, `lint-imports` (import-linter contracts), `pytest` (including the architecture tests in `src/tests/architecture/`: module imports, service exceptions, settings names, `Mapped[]` columns, model metadata (single UUID primary key, shared base and timestamps, indexed foreign keys), `downgrade()`, asyncio markers) with the 80% coverage threshold. pytest fails on SQLAlchemy (`SADeprecationWarning`) and Pydantic v2 (`PydanticDeprecatedSince20`) deprecation warnings (`filterwarnings` in `cockpit-api/pyproject.toml`). It checks all of `cockpit-api`.
- **`make check-app`**: Prettier (`nx format:check`) on the files changed since `BASE`, then lint, typecheck and test with coverage for the Nx projects affected since `BASE`, then knip (unused files, exports and dependencies, across the whole workspace; configured in `cockpit-app/knip.json`; run it as `make check-app` does, `npx knip --tsConfig tsconfig.base.json`, so it resolves the `@cockpit-app/*` aliases). A lib's `src/index.ts` is not a knip entry, so a barrel export nobody imports fails too.
- **`make standards-check`**: `make gate-test` (the gate tooling's own tests), then every executable file in `scripts/standards-checks/`, the one folder for repo-level standards checks (config files, containers, the repo layout). Its checks: `containers.py` (containers standard), `workflows.py` (one major per action, ADR 0007), `parda-me-prerender.py` (ADR 0010), `dependencies.py` (exact pins, no `--legacy-peer-deps`, `npm audit` clean), `lint-ignores.py` (no per-file lint ignores), `migrations-unchanged.py` (no migration that exists on `BASE` is changed or deleted) and `frontend-workspace` (below); `standards_lib.py` is their shared helper and is not executable. `dependencies.py` needs network for `npm audit`. Add a check by dropping an executable script there; it runs from the repo root, and a non-zero exit fails the run after all the others ran. `make check` runs it whatever changed, and the Standards Checks workflow runs it on every PR. The checks use gitleaks (`secrets.sh`: the files git would commit, i.e. tracked files and untracked ones that are not ignored, as they are in the working tree; gitignored local files such as `.env` or `.claude/settings.local.json` are skipped; default rules, no allow-list), shellcheck (`shell.sh`: the backup scripts) and editorconfig-checker (`editorconfig.sh`: whole repo; charset, final newline and trailing whitespace rules come from `cockpit-app/.editorconfig`, the only config, so outside `cockpit-app` the checker's defaults apply); CI installs them (`.github/workflows/standards-checks.yml`, pinned versions). For local runs install them yourself: `brew install gitleaks shellcheck editorconfig-checker`, or the release binaries of [gitleaks](https://github.com/gitleaks/gitleaks/releases) and [editorconfig-checker](https://github.com/editorconfig-checker/editorconfig-checker/releases) plus your package manager's `shellcheck`.
- **`scripts/standards-checks/frontend-workspace`** checks the `cockpit-app` workspace config: `type:*` and `scope:*` tags on every Nx project, Tailwind `@source` for every ui/feature lib an app renders, no `chunkSizeWarningLimit` and `manualChunks` in every app's vite config, coverage thresholds in every vite config with tests, no `paths`/`baseUrl` in project tsconfigs and a `tsconfigPaths` call pointing at `tsconfig.base.json` in every vite config, no `tailwind.config.*`, `@config` or `.scss`, and the E2E file suffixes. It prints one line per violation.
- Fix commands: `make app-format` (Prettier on the files changed since `BASE`), `make api-format` (`ruff format`), and `poetry run ruff check --fix` in `cockpit-api/` for the lint findings ruff can fix. `make api-lint` runs `ruff check` report-only. Missing dependencies fail with the install command (`make app-install`, `make api-install`).

### When It Runs
Enforced by: test (scripts/tests/test_quality_gate.py)

| When | What | How |
|---|---|---|
| Each file Claude edits | Format and lint that file only: Prettier `--write` + ESLint `--fix` in `cockpit-app`, `ruff format` + `ruff check --fix` for `cockpit-api` `.py` files. What the fixers leave goes back to Claude. No typecheck, no tests. | Claude Code `PostToolUse` hook, `.claude/hooks/format-edited-file.py` |
| Every `git push` | `make check` on the working tree you push from, with the `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` git exports to hooks unset; a failure aborts the push. A push that only deletes remote branches skips it. | `.githooks/pre-push`, enabled by `core.hooksPath=.githooks` |
| Every PR | `make check-app BASE=<merge-base with master>` in App Checks, `make check-api` in API Checks; affected builds run as a separate App Checks step. App Checks' Journey tests job runs the journey tests a `cockpit-app/` or `cockpit-api/` change needs against a fresh API stack (`make e2e-stack`); which ones, and whether it blocks the merge: [CI/CD](../../deployment/CICD.md) | `.github/workflows/app-checks.yml`, `api-checks.yml` ([CI/CD](../../deployment/CICD.md)) |
| Every PR | `make standards-check` in Standards Checks, with gitleaks, shellcheck and editorconfig-checker installed. Not yet a required check of the `master` ruleset. | `.github/workflows/standards-checks.yml` |
| Deploys | Deploy API runs `make check-api` through API Checks; the app deploys run their own checks ([CI/CD](../../deployment/CICD.md)) | `.github/workflows/api-deploy.yml`, `app-deploy.yml`, `app-deploy-all.yml` |

- `make install` (or `make hooks-install`) sets `core.hooksPath`. The Claude Code `SessionStart` hook sets it too, so fresh and cloud clones are gated without a manual step.
- Claude Code blocks `git push --no-verify` (`PreToolUse` hook, `.claude/hooks/block-push-no-verify.py`). Fix what `make check` reports instead of skipping it.
- Claude Code blocks `gh issue create` with an assignee (`PreToolUse` hook, `.claude/hooks/block-assigned-issue-create.py`): the pickup run skips assigned issues ([issue tracker](../../agents/issue-tracker.md)).
- The hooks live in `.claude/settings.json`; their tests run with `make gate-test`.

### Deliberately Absent
Enforced by: review

- **No pre-commit hook**: commits stay cheap and local; the gate sits where code leaves the machine.
- **No Claude Code `Stop` hook**: it would run at the end of every reply, plain conversation included.
- **No check instructions in skills**: skills that need a pass/fail signal (`review-fix`, `resolving-merge-conflicts`) refer to `make check`; `tdd` runs the test it is writing, which is the method, not the gate.
