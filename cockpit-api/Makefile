DC = docker compose -f docker-compose.dev.yml
DC_E2E = docker compose -f docker-compose.dev.yml -f docker-compose.e2e.yml
API = $(DC) run --rm cockpit_api

# ── App ──────────────────────────────────────────────────────────────────────
up:
	$(DC) up

up-d:
	$(DC) up -d

down:
	$(DC) down

restart:
	$(DC) restart

logs:
	$(DC) logs -f

# ── Journey tests ────────────────────────────────────────────────────────────
# A fresh stack for the browser tests: API, Postgres and Redis with their data volumes reset, migrated
# (the migrations seed the admin user) and the Store seed script run. Without a .env, writes one
# from the template with a throwaway Redis password and the CORS origins of every App.
e2e-stack: e2e-down
	@mkdir -p .e2e-notes && chmod 777 .e2e-notes  # the API container user must write to the bind mount
	$(DC_E2E) up -d --build --wait cockpit_db cockpit_redis
	$(DC_E2E) run --rm cockpit_api alembic upgrade head
	$(DC_E2E) up -d cockpit_api
	$(DC_E2E) run --rm cockpit_api python scripts/seed_redis_store.py
	@echo "Waiting for the API on :8000"
	@for i in $$(seq 1 60); do curl -fsS http://localhost:8000/health >/dev/null 2>&1 && exit 0; sleep 2; done; \
		echo "The API did not come up: $(DC_E2E) logs cockpit_api" >&2; exit 1

# Stops the stack and resets its data volumes.
e2e-down:
	@test -f .env || { sed -e 's/^REDIS_PASSWORD=.*/REDIS_PASSWORD=e2e-redis-password/' -e 's/^CORS_ORIGINS=.*/CORS_ORIGINS=http:\/\/localhost:4202,http:\/\/localhost:4203,http:\/\/localhost:4204,http:\/\/localhost:4205,http:\/\/localhost:4208/' .env.template > .env; echo "Created .env from .env.template"; }
	$(DC_E2E) down --volumes --remove-orphans

# ── Dependencies ─────────────────────────────────────────────────────────────
install:
	poetry install

# ── Database ─────────────────────────────────────────────────────────────────
migrate:
	$(API) alembic upgrade head

downgrade:
	$(API) alembic downgrade -1

# Usage: make migration m="add_users_table"
migration:
	$(API) alembic revision --autogenerate -m "$(m)"

# ── Tests ────────────────────────────────────────────────────────────────────
test:
	poetry run pytest

test-cov:
	poetry run pytest --cov=src --cov-report=term-missing --cov-fail-under=80

test-docker:
	$(API) pytest

# ── Type check, lint, format ─────────────────────────────────────────────────
typecheck:
	poetry run mypy src

lint:
	poetry run ruff check

format:
	poetry run ruff format

# ── Checks ───────────────────────────────────────────────────────────────────
# What `make check-api` runs from the root: on push and in API Checks CI.
# The gate: docs/standards/global/quality-gate.md
# pytest runs with pyproject's addopts minus the per-file coverage table; the coverage
# threshold (fail_under) still applies.
check: dev-deps no-bare-columns
	poetry run ruff format --check || { echo "ruff: the files above are not formatted. Run: make api-format" >&2; exit 1; }
	poetry run ruff check
	poetry run mypy src
	poetry run lint-imports
	poetry run pytest -q -o addopts="" --tb=short --cov=src --cov-report=

# Every ORM column is `Mapped[T] = mapped_column(...)`: docs/standards/backend/models.md
no-bare-columns:
	@if grep -rn "= Column(" src --include=models.py; then \
		echo "Bare Column() in models: use Mapped[T] = mapped_column(...) instead." >&2; exit 1; fi

# Name the install command instead of failing on a missing tool.
dev-deps:
	@command -v poetry >/dev/null || { echo "cockpit-api: Poetry is not installed. Install it, then run: make api-install" >&2; exit 1; }
	@venv=$$(poetry env info --path 2>/dev/null); for tool in ruff mypy pytest lint-imports; do \
		test -x "$$venv/bin/$$tool" || { echo "cockpit-api: dev dependencies are missing ($$tool). Run: make api-install" >&2; exit 1; }; done

# ── Evals ────────────────────────────────────────────────────────────────────
# MCP tool-selection Eval (docs/backend/EVALS.md). Not part of `make check`: it uses the local Claude Code login,
# costs money and only reports. promptfoo exits 100 on failing cases; PROMPTFOO_PASS_RATE_THRESHOLD=0 keeps that
# from failing the target. summarize.js fails only when every run errored (the setup is broken).
EVAL_DIR = evals/mcp_tools
eval:
	@command -v node >/dev/null || { echo "make eval: Node.js is not installed." >&2; exit 1; }
	@command -v claude >/dev/null || echo "make eval: the 'claude' CLI was not found on PATH; the Agent SDK may fail to start." >&2
	poetry run python -m evals.mcp_tools.export_tools $(EVAL_DIR)/.build/tools.json
	cd evals && npm install --no-audit --no-fund
	sed -e "s#__API_DIR__#$(CURDIR)#g" -e "s#__PYTHON__#$$(poetry env info --path)/bin/python#g" \
		$(EVAL_DIR)/promptfooconfig.yaml > $(EVAL_DIR)/promptfooconfig.generated.yaml
	cd evals && PROMPTFOO_PASS_RATE_THRESHOLD=0 npx promptfoo eval -c mcp_tools/promptfooconfig.generated.yaml \
		--output mcp_tools/.build/results.json
	node $(EVAL_DIR)/summarize.js $(EVAL_DIR)/.build/results.json

# Opens promptfoo's local viewer on the stored results.
eval-view:
	cd evals && npx promptfoo view

# The Graders' own tests (also run by pytest when Node is installed).
eval-test:
	cd evals && node --test mcp_tools/*.test.js

# ── Misc ─────────────────────────────────────────────────────────────────────
shell:
	$(API) bash

.PHONY: e2e-stack e2e-down up up-d down restart logs install migrate downgrade migration test test-cov test-docker typecheck \
	lint format check no-bare-columns dev-deps eval eval-view eval-test shell
