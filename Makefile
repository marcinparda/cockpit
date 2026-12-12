API_DIR = cockpit-api
APP_DIR = cockpit-app

# Base commit for `make check`'s change detection and `nx affected`: the merge-base with
# origin/master. Override it with `make check BASE=<ref>` (CI passes its own).
BASE ?= $(shell git merge-base origin/master HEAD 2>/dev/null)

# ── Root: run everything ──────────────────────────────────────────────────────
run:
	$(MAKE) api-up-d
	cd $(APP_DIR) && npm run start:all

# ── Checks: the quality gate (docs/standards/global/quality-gate.md) ──────────
# Runs check-api and/or check-app for the projects changed since BASE.
check: require-base
	@scripts/check.sh "$(BASE)"

# Bare Column() guard, ruff format check and lint, mypy, pytest (with coverage).
check-api:
	@$(MAKE) --no-print-directory -C $(API_DIR) check

# Prettier on the files changed since BASE, then lint, typecheck and test (with coverage) for the
# Nx projects affected since BASE. NX_OUTPUT_STYLE prints failing tasks in full: Nx's default for an AI
# agent prints only a log file path. Tests run 4 projects at a time: each vitest run spawns a
# worker per core, and more parallel projects than cores starves jsdom tests past their timeout.
NX_OUTPUT_STYLE = --outputStyle=static-failures-only
check-app: require-base require-app-deps
	cd $(APP_DIR) && npx nx format:check --base=$(BASE) \
		|| { echo "Prettier: the files above are not formatted. Run: make app-format" >&2; exit 1; }
	cd $(APP_DIR) && npx nx affected -t lint typecheck --base=$(BASE) --parallel=8 $(NX_OUTPUT_STYLE)
	cd $(APP_DIR) && npx nx affected -t test --base=$(BASE) --parallel=4 $(NX_OUTPUT_STYLE) -- --coverage

require-base:
	@test -n "$(BASE)" || { echo "No BASE: origin/master is missing. Run 'git fetch origin master', or pass BASE=<ref>." >&2; exit 2; }

require-app-deps:
	@test -x $(APP_DIR)/node_modules/.bin/nx || { echo "cockpit-app: dependencies are missing. Run: make app-install" >&2; exit 1; }

# Tests for the gate's own tooling (scripts/, .githooks/, .claude/hooks/).
gate-test:
	python3 -m unittest discover -s scripts/tests -v

# ── API (cockpit-api) ─────────────────────────────────────────────────────────
api-up:
	$(MAKE) -C $(API_DIR) up

api-up-d:
	$(MAKE) -C $(API_DIR) up-d

api-down:
	$(MAKE) -C $(API_DIR) down

api-restart:
	$(MAKE) -C $(API_DIR) restart

api-logs:
	$(MAKE) -C $(API_DIR) logs

api-install:
	$(MAKE) -C $(API_DIR) install

api-migrate:
	$(MAKE) -C $(API_DIR) migrate

api-downgrade:
	$(MAKE) -C $(API_DIR) downgrade

# Usage: make api-migration m="add_users_table"
api-migration:
	$(MAKE) -C $(API_DIR) migration m="$(m)"

api-test:
	$(MAKE) -C $(API_DIR) test

api-test-cov:
	$(MAKE) -C $(API_DIR) test-cov

api-typecheck:
	$(MAKE) -C $(API_DIR) typecheck

api-lint:
	$(MAKE) -C $(API_DIR) lint

api-format:
	$(MAKE) -C $(API_DIR) format

api-shell:
	$(MAKE) -C $(API_DIR) shell

# ── App (cockpit-app) ─────────────────────────────────────────────────────────
app-install:
	cd $(APP_DIR) && npm install

app-run:
	cd $(APP_DIR) && npm run start:all

app-lint:
	cd $(APP_DIR) && npm run lint:all

app-typecheck:
	cd $(APP_DIR) && npm run typecheck:all

# Prettier --write on the files changed since BASE.
app-format: require-base
	cd $(APP_DIR) && npx nx format:write --base=$(BASE)

app-test:
	cd $(APP_DIR) && npm run test:all

app-update-types:
	cd $(APP_DIR) && npm run update:types

app-validate-types:
	cd $(APP_DIR) && npm run validate:types

app-coverage-ui:
	cd $(APP_DIR) && npm run test:coverage-ui

# ── Journey tests (docs/standards/testing/test-writing.md#test-tiers) ────────
# Boots a fresh API dev stack (API, Postgres, Redis; data volumes reset), runs the migrations (they
# seed the admin user) and the Store seed script. WIPES the local dev stack's Postgres and Redis data. Creates cockpit-api/.env from the template when missing.
e2e-stack:
	$(MAKE) -C $(API_DIR) e2e-stack

# Store's journey tests (both tiers) against a fresh stack. The Login and Store dev servers start
# on their usual ports unless already running. `make app-e2e-store PROJECT=e2e` runs one tier.
PROJECT ?=
app-e2e-store: e2e-stack
	cd $(APP_DIR) && npx nx e2e store-e2e $(if $(PROJECT),-- --project=$(PROJECT))

# Login's magic link journeys: the API is mocked, so only the Login dev server (4202) is needed.
app-e2e-login:
	cd $(APP_DIR) && npx nx e2e login-e2e

# parda.me's journeys: builds the site from the e2e fixture content and serves it from the
# production nginx config in Docker (port 4300). No API stack.
app-e2e-parda-me:
	cd $(APP_DIR) && npx nx e2e parda-me-e2e

# Journey tests (both tiers) of every Nx project affected since BASE, against the stack `e2e-stack`
# booted. One project at a time: all of them share the stack and their Apps' dev servers on fixed
# ports. Nx can't see cockpit-api/, so API changes pick nothing here; App Checks adds those itself.
app-e2e-affected: require-base require-app-deps
	cd $(APP_DIR) && npx nx affected -t e2e --base=$(BASE) --parallel=1 $(NX_OUTPUT_STYLE)

# Stops the stack `e2e-stack` booted.
e2e-down:
	$(MAKE) -C $(API_DIR) e2e-down

# ── Deployment scripts ────────────────────────────────────────────────────────
# Needs Docker; refuses to run where a cockpit_redis_prod container exists.
scripts-test:
	deployment-scripts/tests/redis-backup-restore.sh

# ── Local GitHub Actions (.github/actions/) ───────────────────────────────────
# Needs OpenSSH (ssh, ssh-keygen) and bash; no network.
actions-test:
	python3 -m unittest discover -s .github/actions/tests -v

# ── Combined ──────────────────────────────────────────────────────────────────
install:
	$(MAKE) api-install
	$(MAKE) app-install
	$(MAKE) hooks-install

# Point this clone at the checked-in git hooks (.githooks/pre-push runs make check).
hooks-install:
	git config core.hooksPath .githooks

test:
	$(MAKE) api-test
	$(MAKE) app-test

.PHONY: run \
	check check-api check-app require-base require-app-deps gate-test \
	api-up api-up-d api-down api-restart api-logs \
	api-install api-migrate api-downgrade api-migration \
	api-test api-test-cov api-typecheck api-lint api-format api-shell \
	app-install app-run app-lint app-typecheck app-format app-test \
	app-update-types app-validate-types app-coverage-ui \
	e2e-stack e2e-down app-e2e-store app-e2e-login app-e2e-parda-me app-e2e-affected \
	scripts-test actions-test install hooks-install test
