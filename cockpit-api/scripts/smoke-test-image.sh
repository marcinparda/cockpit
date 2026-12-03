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
#   5. with a root-owned Vault, the API never becomes healthy (startup fails)
#   6. with one root-owned folder in an otherwise app-owned Vault (a partial chown),
#      startup fails too and names that folder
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
MCP_TOKEN="smoke-access-token"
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

own_vault() {  # own_vault <uid:gid> [path inside the Vault]
    docker run --rm --user 0 --entrypoint chown -v "${VAULT}:/vault" "$IMAGE" -R "$1" "/vault/${2:-}"
}

start_api() {
    docker rm -f "$API" >/dev/null 2>&1 || true
    docker run -d --name "$API" --network "$NET" -p 127.0.0.1::8000 \
        -e DB_USER=smoke -e DB_PASSWORD=smoke -e DB_HOST="$DB" -e DB_NAME=smoke -e DB_PORT=5432 \
        -e REDIS_STORE_URL="redis://${REDIS}:6379" \
        -e BRAIN_NOTES_PATH="$VAULT_IN_CONTAINER" \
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
mcp() {  # mcp <json-rpc body> [extra curl args...]; prints the response
    local body="$1"; shift
    curl -s -X POST "${API_URL}/mcp/mcp" \
        -H "Authorization: Bearer ${MCP_TOKEN}" \
        -H "Content-Type: application/json" \
        -H "Accept: application/json, text/event-stream" \
        ${MCP_SESSION:+-H "mcp-session-id: ${MCP_SESSION}"} \
        "$@" -d "$body"
}

mcp_init() {  # opens an MCP session and stores its id in MCP_SESSION
    MCP_SESSION="$(mcp '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}' \
        -D - -o /dev/null \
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
mkdir -p "${VAULT}/inbox" "${VAULT}/legacy"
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

seed_mcp_token() {  # an active Admin User, an OAuth client and a valid Access token (stored hashed), straight into Postgres
    docker exec -i "$DB" psql -q -v ON_ERROR_STOP=1 -U smoke -d smoke <<SQL
INSERT INTO users (id, email, password_hash, is_active, role_id, password_changed, created_at, updated_at)
SELECT uuid_generate_v4(), 'smoke@example.com', 'x', true, id, true, now(), now() FROM user_roles WHERE name = 'Admin';
INSERT INTO oauth_clients (id, client_id, client_name, redirect_uris, grant_types, response_types, token_endpoint_auth_method, is_active, created_at, updated_at)
VALUES (gen_random_uuid(), 'smoke-client', 'smoke', '[]', 'authorization_code', 'code', 'none', true, now(), now());
INSERT INTO oauth_access_tokens (id, token_hash, grant_id, client_id, user_id, expires_at, is_revoked, refresh_token_is_revoked, created_at, updated_at)
SELECT gen_random_uuid(), encode(sha256(convert_to('${MCP_TOKEN}', 'UTF8')), 'hex'), gen_random_uuid(), 'smoke-client', id, now() + interval '1 hour', false, false, now(), now()
FROM users WHERE email = 'smoke@example.com';
SQL
}
seed_mcp_token

unauth_status="$(curl -s -o /dev/null -w '%{http_code}' -X POST "${API_URL}/mcp/mcp" -H "Authorization: Bearer not-a-token" \
    -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d '{}')"
if [[ "$unauth_status" == "401" ]]; then
    pass "MCP rejects a bearer that is not an OAuth Access token"
else
    fail "MCP returned ${unauth_status} for an unknown bearer, expected 401"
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

expect_startup_failure() {  # expect_startup_failure <case> <first path the error must name>
    start_api
    if wait_healthy 30; then
        fail "API became healthy with ${1}"
        return
    fi
    api_logs="$(docker logs "$API" 2>&1)"
    if grep -qF "can't write, e.g. ${2}" <<<"$api_logs"; then
        pass "${1} fails startup naming ${2}"
    else
        fail "API unhealthy with ${1}, but logs don't name ${2}"
        docker logs --tail=30 "$API" || true
    fi
}

# ── Unwritable Vault: startup must fail ──────────────────────────────────────
own_vault "0:0" legacy
expect_startup_failure "one root-owned folder" "legacy"

own_vault "0:0"
expect_startup_failure "a root-owned Vault" "."

echo
if [[ "$failures" -eq 0 ]]; then
    echo "All smoke checks passed"
else
    echo "${failures} smoke check(s) failed"
    exit 1
fi
