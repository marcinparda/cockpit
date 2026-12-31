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

# ruff format check and lint, mypy, import-linter, pytest (with coverage).
check-api:
	@$(MAKE) --no-print-directory -C $(API_DIR) check

# Prettier on the files changed since BASE, then lint, typecheck and test (with coverage) for the
# Nx projects affected since BASE, then knip on the whole workspace (unused files, exports and
# dependencies; --tsConfig gives it the path aliases). NX_OUTPUT_STYLE prints failing tasks in full:
# Nx's default for an AI agent prints only a log file path. Tests run 4 projects at a time: each
# vitest run spawns a worker per core, and more parallel projects than cores starves jsdom tests past their timeout.
NX_OUTPUT_STYLE = --outputStyle=static-failures-only
check-app: require-base require-app-deps
	cd $(APP_DIR) && npx nx format:check --base=$(BASE) \
		|| { echo "Prettier: the files above are not formatted. Run: make app-format" >&2; exit 1; }
	cd $(APP_DIR) && npx nx affected -t lint typecheck --base=$(BASE) --parallel=8 $(NX_OUTPUT_STYLE)
	cd $(APP_DIR) && npx nx affected -t test --base=$(BASE) --parallel=4 $(NX_OUTPUT_STYLE) -- --coverage
	cd $(APP_DIR) && npx knip --tsConfig tsconfig.base.json

# The reservations demo (docs/projects/reservations-demo/README.md): lint, typecheck, boots its stack
# and runs the gateway API tests and the journey tests against it. Needs Docker, Python and Node.
check-reservations-demo:
	@reservations-demo/check.sh

require-base:
	@test -n "$(BASE)" || { echo "No BASE: origin/master is missing. Run 'git fetch origin master', or pass BASE=<ref>." >&2; exit 2; }

require-app-deps:
	@test -x $(APP_DIR)/node_modules/.bin/nx || { echo "cockpit-app: dependencies are missing. Run: make app-install" >&2; exit 1; }

# Tests for the gate's own tooling (scripts/, .githooks/, .claude/hooks/).
gate-test:
	python3 -m unittest discover -s scripts/tests -v

# Repo-level standards checks: gate-test, then every executable file in scripts/standards-checks/
# (run from the repo root, in name order; any failure fails the run after all have run). Add a
# check by dropping a script there. Needs gitleaks, shellcheck and editorconfig-checker on PATH
# for the checks that use them (docs/standards/global/quality-gate.md).
standards-check: gate-test
	@status=0; \
	for check in $$(find scripts/standards-checks -maxdepth 1 -type f -perm -u+x 2>/dev/null | sort); do \
		echo "standards-check: $$check"; \
		"$$check" || status=1; \
	done; \
	exit $$status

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

# MCP tool-selection Eval: reports pass rates, never gates (docs/backend/EVALS.md).
eval:
	$(MAKE) -C $(API_DIR) eval

eval-view:
	$(MAKE) -C $(API_DIR) eval-view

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

# ── Reservations demo (reservations-demo/) ────────────────────────────────────
# Starts the gateway, Reservations, their two Postgres containers and the frontend, and waits for
# their health checks. Frontend: http://localhost:4400, gateway: http://localhost:8400.
demo-up:
	cd reservations-demo && docker compose up --build --wait --detach

demo-down:
	cd reservations-demo && docker compose down --volumes --remove-orphans

demo-logs:
	cd reservations-demo && docker compose logs --follow

# Boots the stack, records the three scenarios (payment accepted, payment declined, hold expired) and
# writes reservations-demo/media/recording.webm, recording.gif (needs ffmpeg) and the screenshots next to it, then tears the stack down.
demo-record:
	@reservations-demo/record.sh

# Messages that kept failing (after MAX_RETRIES retries) and messages no contract describes wait in a dead-letter queue.
# demo-dlq lists them without taking them off the queue; demo-dlq-requeue sends them all back, or one with ID=<message id>
# (an unknown id sends nothing back and fails).
demo-dlq:
	cd reservations-demo && for service in reservations payments; do docker compose exec -T $$service python -m app.dlq list; done

demo-dlq-requeue:
	@cd reservations-demo && if [ -z "$(ID)" ]; then \
		for service in reservations payments; do docker compose exec -T $$service python -m app.dlq requeue || exit 1; done; \
	else \
		sent=; for service in reservations payments; do \
			docker compose exec -T $$service python -m app.dlq requeue "$(ID)" 2>/dev/null && sent=1; \
		done; \
		[ -n "$$sent" ] || { echo "No dead-lettered message with id $(ID); nothing was sent back" >&2; exit 1; }; \
	fi

# ── Journey tests (docs/standards/testing/test-writing.md#test-tiers) ────────
# Boots a fresh API dev stack (API, Postgres, Redis; data volumes reset), runs the migrations (they
# seed the admin user) and the Store seed script. WIPES the local dev stack's Postgres and Redis data. Creates cockpit-api/.env from the template when missing.
e2e-stack:
	$(MAKE) -C $(API_DIR) e2e-stack

# One App's journey tests: `make app-e2e APP=<app>` runs `<app>-e2e` for any App that has one. Boots a
# fresh `e2e-stack` first unless the App is listed in E2E_NO_STACK_APPS (Login mocks its API, parda.me
# has none). Nx starts the Apps' dev servers on their usual ports unless already running. Switches:
#   UI=1               Playwright's UI mode (pick, step and watch tests)
#   HEADED=1           show the browser
#   PROJECT=<tier>     one tier only: e2e or mocked-e2e
E2E_NO_STACK_APPS := login parda-me
E2E_APPS := $(patsubst $(APP_DIR)/apps/%-e2e,%,$(wildcard $(APP_DIR)/apps/*-e2e))
PROJECT ?=
UI ?=
HEADED ?=
app-e2e:
	@if [ -z "$(APP)" ] || [ ! -d "$(APP_DIR)/apps/$(APP)-e2e" ]; then \
		echo "app-e2e: APP='$(APP)' has no journey tests. Apps that do: $(E2E_APPS)"; \
		echo "usage: make app-e2e APP=<app> [UI=1] [HEADED=1] [PROJECT=e2e|mocked-e2e]"; \
		exit 1; \
	fi
	$(if $(filter $(APP),$(E2E_NO_STACK_APPS)),,@$(MAKE) e2e-stack)
	cd $(APP_DIR) && npx nx e2e $(APP)-e2e $(if $(or $(UI),$(HEADED),$(PROJECT)),-- $(if $(UI),--ui) $(if $(HEADED),--headed) $(if $(PROJECT),--project=$(PROJECT)))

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

# ── Observability: Grafana, Loki and Alloy (docs/deployment/OBSERVABILITY.md) ─
# GRAFANA_ADMIN_PASSWORD has no default: `GRAFANA_ADMIN_PASSWORD=<password> make observability-up`.
# Grafana: http://localhost:3000. Needs Docker. `observability-down` stops it and keeps the data.
observability-up:
	docker compose -f observability/docker-compose.yml up -d

observability-down:
	docker compose -f observability/docker-compose.yml down

# Starts a throwaway stack, writes a log line and reads it back through Grafana; removes everything.
observability-smoke-test:
	scripts/observability-smoke-test.sh

# ── Local GitHub Actions (.github/actions/) and workflow guards ────────────────
# Needs OpenSSH (ssh, ssh-keygen) and bash; no network.
actions-test:
	python3 -m unittest discover -s .github/actions/tests -v
	python3 -m unittest discover -s .github/workflows/tests -v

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
	check check-api check-app check-reservations-demo demo-up demo-down demo-record demo-logs demo-dlq demo-dlq-requeue require-base require-app-deps gate-test standards-check \
	api-up api-up-d api-down api-restart api-logs \
	api-install api-migrate api-downgrade api-migration \
	api-test api-test-cov api-typecheck api-lint api-format api-shell eval eval-view \
	app-install app-run app-lint app-typecheck app-format app-test \
	app-update-types app-validate-types app-coverage-ui \
	e2e-stack e2e-down app-e2e app-e2e-affected \
	observability-up observability-down observability-smoke-test \
	scripts-test actions-test install hooks-install test
