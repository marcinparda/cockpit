#!/bin/bash
# Smoke test of the built API `production` image as a non-root user against a bind-mounted Vault.
#
# Usage: cockpit-api/scripts/smoke-test-image.sh [image]
#   image  defaults to a fresh local build of the `production` target (cockpit-api:smoke)
#
# Runs Postgres + Redis + the API on a throwaway Docker network and checks:
#   1. the API process does not run as root
#   2. GET /health returns 200 after migrations
#   3. a Brain write through the MCP tool creates a Note file on the host mount
#   4. a Note created beforehand with the Vault owner's UID/GID can be updated
#   5. with a root-owned Vault, the API never becomes healthy (startup fails loudly)
#
# Vault ownership is set from inside a container (`--user 0`), so the host needs no sudo.

set -euo pipefail

cd "$(dirname "$0")/.."

IMAGE="${1:-cockpit-api:smoke}"
POSTGRES_IMAGE="postgres:15.20-alpine"
REDIS_IMAGE="redis:8.12-alpine"
RUN_ID="smoke-$$"
NET="${RUN_ID}-net"
DB="${RUN_ID}-db"
REDIS="${RUN_ID}-redis"
API="${RUN_ID}-api"
VAULT_IN_CONTAINER="/data/notes"
MCP_KEY="smoke-key"
WORK="$(mktemp -d)"
VAULT="${WORK}/vault"
mkdir -p "$VAULT"

failures=0
pass() { echo "PASS: $*"; }
fail() { echo "FAIL: $*"; failures=$((failures + 1)); }

cleanup() {
    docker rm -f "$API" "$DB" "$REDIS" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
    # Vault files belong to the app user or root; delete them from a root container.
    docker run --rm --user 0 --entrypoint rm -v "${WORK}:/work" "$IMAGE" -rf /work/vault >/dev/null 2>&1 || true
    rm -rf "$WORK"
}
trap cleanup EXIT

if [[ $# -eq 0 ]]; then
    echo "Building production image as ${IMAGE}..."
    docker build -q --target production -t "$IMAGE" . >/dev/null
fi

# The image's runtime user; the Vault on the host must be owned by it.
APP_UID="$(docker run --rm --entrypoint id "$IMAGE" -u)"
APP_GID="$(docker run --rm --entrypoint id "$IMAGE" -g)"
echo "Image runs as ${APP_UID}:${APP_GID}"

own_vault() {  # own_vault <uid:gid>
    docker run --rm --user 0 --entrypoint chown -v "${VAULT}:/vault" "$IMAGE" -R "$1" /vault
}

start_api() {
    docker rm -f "$API" >/dev/null 2>&1 || true
    docker run -d --name "$API" --network "$NET" -p 127.0.0.1::8000 \
        -e DB_USER=smoke -e DB_PASSWORD=smoke -e DB_HOST="$DB" -e DB_NAME=smoke -e DB_PORT=5432 \
        -e REDIS_STORE_URL="redis://${REDIS}:6379" \
        -e BRAIN_NOTES_PATH="$VAULT_IN_CONTAINER" \
        -e MCP_API_KEY="$MCP_KEY" \
        -e ENVIRONMENT=test \
        -v "${VAULT}:${VAULT_IN_CONTAINER}" \
        "$IMAGE" >/dev/null
    API_URL="http://$(docker port "$API" 8000/tcp | head -1)"
}

wait_healthy() {  # wait_healthy <attempts>; 0 when /health returns 200
    for _ in $(seq 1 "$1"); do
        if curl -sf "${API_URL}/health" >/dev/null 2>&1; then return 0; fi
        if [[ "$(docker inspect -f '{{.State.Running}}' "$API")" != "true" ]]; then return 1; fi
        sleep 1
    done
    return 1
}

MCP_SESSION=""
mcp() {  # mcp <json-rpc body>; prints the response
    curl -s -X POST "${API_URL}/mcp/mcp" \
        -H "Authorization: Bearer ${MCP_KEY}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json, text/event-stream" \
        ${MCP_SESSION:+-H "mcp-session-id: ${MCP_SESSION}"} \
        -d "$1"
}

mcp_init() {
    MCP_SESSION="$(curl -s -D - -o /dev/null -X POST "${API_URL}/mcp/mcp" \
        -H "Authorization: Bearer ${MCP_KEY}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json, text/event-stream" \
        -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}' \
        | awk -F': ' 'tolower($1)=="mcp-session-id" {print $2}' | tr -d '\r')"
    mcp '{"jsonrpc":"2.0","method":"notifications/initialized"}' >/dev/null
}

mcp_tool() {  # mcp_tool <name> <arguments-json>
    mcp "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"$1\",\"arguments\":$2}}"
}

echo "Starting Postgres and Redis..."
docker network create "$NET" >/dev/null
docker run -d --name "$DB" --network "$NET" \
    -e POSTGRES_USER=smoke -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=smoke \
    "$POSTGRES_IMAGE" >/dev/null
docker run -d --name "$REDIS" --network "$NET" "$REDIS_IMAGE" >/dev/null
until docker exec "$DB" pg_isready -U smoke -d smoke >/dev/null 2>&1; do sleep 1; done

# ── Vault owned by the app user ─────────────────────────────────────────────
mkdir -p "${VAULT}/inbox"
printf -- '---\ntitle: Existing\ntype: note\n---\nold body\n' > "${VAULT}/inbox/existing.md"
own_vault "${APP_UID}:${APP_GID}"

start_api

if [[ "$(docker exec "$API" id -u)" != "0" ]]; then
    pass "API runs as non-root (uid $(docker exec "$API" id -u))"
else
    fail "API runs as root"
fi

if wait_healthy 60; then
    pass "GET /health returns 200 after migrations"
else
    fail "API never became healthy"
    docker logs --tail=30 "$API" || true
fi

mcp_init
created="$(mcp_tool brain_create_note '{"path":"inbox/smoke.md","title":"Smoke","body":"written by smoke test"}')"
if [[ -f "${VAULT}/inbox/smoke.md" ]] && grep -q "written by smoke test" "${VAULT}/inbox/smoke.md"; then
    pass "brain_create_note created a Note on the host mount"
else
    fail "brain_create_note did not create the Note: ${created}"
fi

updated="$(mcp_tool brain_update_note '{"path":"inbox/existing.md","body":"new body"}')"
if grep -q "new body" "${VAULT}/inbox/existing.md"; then
    pass "existing Note owned by ${APP_UID}:${APP_GID} was updated"
else
    fail "existing Note was not updated: ${updated}"
fi

# ── Vault owned by root (the state before the one-off chown) ────────────────
docker rm -f "$API" >/dev/null
own_vault "0:0"
start_api

if wait_healthy 30; then
    fail "API became healthy with a root-owned Vault"
else
    api_logs="$(docker logs "$API" 2>&1)"
    if grep -q "Permission denied\|readonly database" <<<"$api_logs"; then
        pass "root-owned Vault fails startup with a permission error"
    else
        fail "API unhealthy with root-owned Vault, but no permission error in logs"
        docker logs --tail=30 "$API" || true
    fi
fi

echo
if [[ "$failures" -eq 0 ]]; then
    echo "All smoke checks passed"
else
    echo "${failures} smoke check(s) failed"
    exit 1
fi
