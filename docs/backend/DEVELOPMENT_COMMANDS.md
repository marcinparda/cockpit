# Development Commands

## Running the Application

```bash
# Start development environment with auto-reload
docker compose -f docker-compose.dev.yml up

# Run API container for one-off commands
docker compose -f docker-compose.dev.yml run --rm cockpit_api <command>
```

The API container runs as non-root `1000:1003` (see [`containers.md`](../standards/global/containers.md)). The bind-mounted Vault (`/data/notes`) must be owned by it, or startup fails on the search index. A Vault written by the old root container needs a one-off fix:

```bash
sudo chown -R 1000:1003 /data/notes
```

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

## Dependencies

```bash
# Install dependencies after modifying pyproject.toml
poetry install
```
