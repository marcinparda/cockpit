#!/usr/bin/env bash
# `make check-reservations-demo`: lint, typecheck, then boot the stack and run the gateway API tests
# and the journey tests against it. Needs Docker, Python 3.12 and Node. Tears the stack down at the end.
set -euo pipefail
cd "$(dirname "$0")"

[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install --quiet -r requirements-dev.txt

.venv/bin/ruff format --check .
.venv/bin/ruff check .
for service in gateway reservations; do
  (cd "$service" && ../.venv/bin/mypy --strict app)
done

(cd frontend && npm ci --silent && npm run --silent typecheck && npx --no-install playwright install chromium)

trap 'docker compose down --volumes --remove-orphans' EXIT
docker compose up --build --wait --detach

.venv/bin/pytest
(cd frontend && npm run --silent e2e)
