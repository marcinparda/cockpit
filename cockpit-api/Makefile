DC = docker compose -f docker-compose.dev.yml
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
	poetry run pytest -q -o addopts="" --tb=short --cov=src --cov-report=

# Every ORM column is `Mapped[T] = mapped_column(...)`: docs/standards/backend/models.md
no-bare-columns:
	@if grep -rn "= Column(" src --include=models.py; then \
		echo "Bare Column() in models: use Mapped[T] = mapped_column(...) instead." >&2; exit 1; fi

# Name the install command instead of failing on a missing tool.
dev-deps:
	@command -v poetry >/dev/null || { echo "cockpit-api: Poetry is not installed. Install it, then run: make api-install" >&2; exit 1; }
	@venv=$$(poetry env info --path 2>/dev/null); for tool in ruff mypy pytest; do \
		test -x "$$venv/bin/$$tool" || { echo "cockpit-api: dev dependencies are missing ($$tool). Run: make api-install" >&2; exit 1; }; done

# ── Misc ─────────────────────────────────────────────────────────────────────
shell:
	$(API) bash

.PHONY: up up-d down restart logs install migrate downgrade migration test test-cov test-docker typecheck \
	lint format check no-bare-columns dev-deps shell
