#!/usr/bin/env bash
# The journey-test projects an API change since <base> needs, one name per line: App Checks'
# Journey tests job runs them beside what `nx affected` picks (Nx can't see cockpit-api/).
#
# - A change under SHARED (below) needs every `cockpit-app/apps/*-e2e` project.
# - Otherwise a project is needed when an API path of an App it tests changed: each App's
#   project.json lists the API code it calls in `metadata.apiPaths`, and an e2e project tests
#   the Apps in its `implicitDependencies`. Paths are prefixes from the repo root.
# Rules: docs/deployment/CICD.md (Journey tests).
#
# Usage: scripts/e2e-projects-for-api.sh <base>
set -euo pipefail

base=${1:?usage: scripts/e2e-projects-for-api.sh <base>}
cd "$(git rev-parse --show-toplevel)"

# What every journey runs on: the API's app shell, its login and users, the migrations that seed
# the admin, and how `make e2e-stack` builds and starts the stack.
SHARED=(
  cockpit-api/src/main.py
  cockpit-api/src/core
  cockpit-api/src/common
  cockpit-api/src/services/authentication
  cockpit-api/src/services/authorization
  cockpit-api/src/services/users
  cockpit-api/alembic
  cockpit-api/alembic.ini
  cockpit-api/Dockerfile
  cockpit-api/entrypoint.sh
  cockpit-api/pyproject.toml
  cockpit-api/poetry.lock
  cockpit-api/docker-compose.dev.yml
  cockpit-api/docker-compose.e2e.yml
  cockpit-api/Makefile
  cockpit-api/.env.template
)

changed() {
  ! git diff --quiet "$base" -- "$@"
}

shared_changed=false
if changed "${SHARED[@]}"; then
  shared_changed=true
fi

# Each project's apiPaths by name, e.g. {"store": ["cockpit-api/src/services/redis_store", ...]}.
api_paths=$(jq -s 'map({(.name): (.metadata.apiPaths // [])}) | add // {}' cockpit-app/apps/*/project.json)

for project_json in cockpit-app/apps/*-e2e/project.json; do
  [ -e "$project_json" ] || continue
  mapfile -t paths < <(jq -r --argjson api_paths "$api_paths" \
    '[.implicitDependencies // [] | .[] | $api_paths[.] // [] | .[]] | unique | .[]' "$project_json")
  if $shared_changed || { [ ${#paths[@]} -gt 0 ] && changed "${paths[@]}"; }; then
    jq -r .name "$project_json"
  fi
done
