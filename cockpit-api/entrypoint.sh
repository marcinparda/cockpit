#!/bin/bash
set -eo pipefail

# Every line this container writes to stdout is one JSON object (docs/standards/backend/logging.md).
log() {
  printf '{"time":"%s","level":"INFO","logger":"entrypoint","message":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%S.000+00:00)" "$1"
}

# Wait for the database to be ready
log "Waiting for database..."
while ! nc -z $DB_HOST $DB_PORT; do
  sleep 0.1
done
log "Database is ready!"

# Run database migrations
log "Running database migrations..."
/app/.venv/bin/alembic upgrade head 2>&1 | /app/.venv/bin/python scripts/json_lines.py alembic

# If command is provided, execute it, otherwise start the application
if [ "$#" -gt 0 ]; then
  exec "$@"
else
  # Start the application with uvicorn
  log "Starting the application..."
  exec uvicorn src.main:app --host 0.0.0.0 --port 8000
fi