# Development Commands

## Running the Application

```bash
# Start development environment with auto-reload
docker compose -f docker-compose.dev.yml up

# Run API container for one-off commands
docker compose -f docker-compose.dev.yml run --rm cockpit_api <command>
```

The API container runs as its non-root app user (UID/GID in [`containers.md`](../standards/global/containers.md)). The bind-mounted Vault (`/data/notes`) must be owned by that user, or startup fails with `vault_not_writable`. To hand root-owned Vault files to it:

```bash
sudo chown -R 1000:1003 /data/notes
```

## Journey-test stack

`make e2e-stack` (repo root) boots a fresh stack for the browser tests: dev compose plus `docker-compose.e2e.yml` (throwaway Vault), migrations, Store seed script. It resets the dev data volumes. See [Running Journey Tests](../standards/testing/test-writing.md#running-journey-tests).

## Database Management

```bash
# Create new migration
docker compose -f docker-compose.dev.yml run --rm cockpit_api alembic revision --autogenerate -m "<migration_message>"

# Apply migrations
docker compose -f docker-compose.dev.yml run --rm cockpit_api alembic upgrade head

# Downgrade migration
docker compose -f docker-compose.dev.yml run --rm cockpit_api alembic downgrade -1
```

## Testing

```bash
# Run all tests (local - faster)
poetry run pytest

# Run all tests (Docker)
docker compose -f docker-compose.dev.yml run --rm cockpit_api pytest

# Run specific test file
poetry run pytest src/tests/test_auth.py

# Run with coverage
poetry run pytest --cov=src

# Smoke test the production image (non-root user, /health, Brain writes, root-owned Vault fails)
scripts/smoke-test-image.sh
```

## Type Checking

```bash
# Type-check app code and tests (part of make check-api; must exit 0)
poetry run mypy src

# Same, via make
make typecheck
```

Rules and per-module settings: [`python.md`](../standards/backend/python.md#mypy-strict-optional-enforced-in-ci).

## Lint and Format

```bash
# Format (ruff format)
make format

# Lint (ruff check); add --fix to apply the safe fixes
poetry run ruff check

# Everything the push gate runs for the API: column guard, ruff, mypy, tests
make -C .. check-api
```

What runs when: [quality gate](../standards/global/quality-gate.md).

## Dependencies

```bash
# Install dependencies after modifying pyproject.toml
poetry install
```

## Evals

`make eval` runs the MCP tool-selection Eval (not part of `make check`; needs a Claude Code login and costs usage). See [`EVALS.md`](EVALS.md).
