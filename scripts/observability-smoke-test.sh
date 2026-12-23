#!/usr/bin/env bash
# Smoke test of the logs stack (docs/deployment/OBSERVABILITY.md): starts observability/docker-compose.yml,
# lets a container write an MCP-style log line, and reads it back through Grafana's Loki data source
# by container and by a field of the line. Needs Docker. Leaves nothing running or on disk.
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
docker run -d --name "$writer" alpine:3.21 sh -c \
  'while true; do echo "INFO mcp_tool_call {\"tool\": \"smoke_tool\", \"outcome\": \"ok\"}"; sleep 2; done' >/dev/null

query='{container="'"$writer"'", level="INFO"} |= "mcp_tool_call" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | tool="smoke_tool"'
url="http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/loki/loki/api/v1/query_range"

# Grafana, Loki and Alloy take a while to come up and to pass the first line along.
for _ in $(seq 1 60); do
  result=$(curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" --get "$url" \
    --data-urlencode "query=${query}" --data-urlencode "since=10m" || true)
  if [[ "$result" == *'"tool":"smoke_tool"'* || "$result" == *'"tool": "smoke_tool"'* ]]; then
    echo "Smoke test passed: the log line was found in Loki through Grafana, by container and field"
    exit 0
  fi
  sleep 3
done

echo "Smoke test failed: the log line did not reach Grafana's Loki data source. Last answer: ${result:-<none>}" >&2
exit 1
