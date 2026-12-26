#!/usr/bin/env bash
# Smoke test of the logs stack (docs/deployment/OBSERVABILITY.md): starts observability/docker-compose.yml,
# lets a container write an MCP tool-call line in the API's JSON format and a line that only mentions a level,
# and reads them back through Grafana's Loki data source: the first by container, level and a field, the second
# without a level. Needs Docker. Leaves nothing running or on disk.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export COMPOSE_PROJECT_NAME=cockpit-observability-smoke
export GRAFANA_PORT="${GRAFANA_PORT:-3300}"
GRAFANA_ADMIN_PASSWORD=$(openssl rand -hex 16)
export GRAFANA_ADMIN_PASSWORD
writer=observability-smoke-writer
compose=(docker compose -f "$root/observability/docker-compose.yml")

# shellcheck disable=SC2329  # runs through the EXIT trap
cleanup() {
  status=$?
  if [[ $status -ne 0 ]]; then
    echo "Smoke test failed; stack logs:" >&2
    "${compose[@]}" logs --tail 40 >&2 || true
  fi
  docker rm -f "$writer" >/dev/null 2>&1 || true
  "${compose[@]}" down -v >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

"${compose[@]}" up -d

docker rm -f "$writer" >/dev/null 2>&1 || true
api_line='{"time": "2026-01-01T00:00:00.000+00:00", "level": "INFO", "logger": "smoke", "message": "mcp_tool_call {\"tool\": \"smoke_tool\", \"outcome\": \"ok\"}"}'
mention_line='"GET /smoke/ERROR HTTP/1.1" 404'
docker run -d --name "$writer" -e API_LINE="$api_line" -e MENTION_LINE="$mention_line" alpine:3.21 sh -c \
  'while true; do printf "%s\n" "$MENTION_LINE" "$API_LINE"; sleep 2; done' >/dev/null

query='{container="'"$writer"'", level="INFO"} |= "mcp_tool_call" | json | line_format "{{.message}}" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | tool="smoke_tool"'
mention_query='{container="'"$writer"'", level=""} |= "/smoke/ERROR"'
url="http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/loki/loki/api/v1/query_range"

ask() {
  curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" --get "$url" \
    --data-urlencode "query=$1" --data-urlencode "since=10m" || true
}

# Grafana, Loki and Alloy take a while to come up and to pass the first line along.
for _ in $(seq 1 60); do
  result=$(ask "$query")
  mention=$(ask "$mention_query")
  if [[ "$result" == *'"tool":"smoke_tool"'* && "$mention" == *'/smoke/ERROR'* ]]; then
    echo "Smoke test passed: the tool-call line was found by container, level and field, the other one without a level"
    exit 0
  fi
  sleep 3
done

echo "Smoke test failed: the log lines were not found through Grafana's Loki data source. Last answers: ${result:-<none>} ${mention:-<none>}" >&2
exit 1
