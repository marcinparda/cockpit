#!/usr/bin/env bash
# Smoke test of the logs and metrics stack (docs/deployment/OBSERVABILITY.md): starts observability/docker-compose.yml,
# lets a container write an MCP tool-call line in the API's JSON format and a line that only mentions a level,
# and reads them back through Grafana's Loki data source: the first by container, level and a field, the second
# without a level. It also sends an OTLP metric to Alloy and reads it, the Pi's memory and a container's memory limit
# back through Grafana's Prometheus data source, and sends an OTLP trace and reads it back by its ID through Grafana's
# Tempo data source. Needs Docker. Leaves nothing running or on disk.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export GRAFANA_PORT="${GRAFANA_PORT:-3300}"
GRAFANA_ADMIN_PASSWORD=$(openssl rand -hex 16)
export GRAFANA_ADMIN_PASSWORD
writer=observability-smoke-writer
compose=(docker compose -p cockpit-observability-smoke -f "$root/observability/docker-compose.yml")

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
docker run -d --name "$writer" -e API_LINE="$api_line" -e MENTION_LINE="$mention_line" alpine:3.21.10 sh -c \
  'while true; do printf "%s\n" "$MENTION_LINE" "$API_LINE"; sleep 2; done' >/dev/null

# An OTLP/JSON counter pushed to Alloy from inside the stack's network, as the API does.
network=cockpit-observability-smoke_default
send_metric() {
  local body
  body='{"resourceMetrics":[{"resource":{"attributes":[{"key":"service.name","value":{"stringValue":"smoke"}}]},"scopeMetrics":[{"metrics":[{"name":"smoke.metric","sum":{"aggregationTemporality":2,"isMonotonic":true,"dataPoints":[{"asInt":"7","startTimeUnixNano":"1","timeUnixNano":"'"$(date +%s)"'000000000"}]}}]}]}]}'
  docker run --rm --network "$network" alpine:3.21.10 wget -q -O- --header 'Content-Type: application/json' \
    --post-data "$body" http://alloy:4318/v1/metrics >/dev/null 2>&1 || true
}
prom_url="http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/prometheus/api/v1/query"
ask_prom() {
  curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" --get "$prom_url" --data-urlencode "query=$1" || true
}

# An OTLP/JSON trace with one span, pushed to Alloy the same way and read back by its ID.
trace_id=$(openssl rand -hex 16)
send_trace() {
  local now body
  now=$(date +%s)
  body='{"resourceSpans":[{"resource":{"attributes":[{"key":"service.name","value":{"stringValue":"smoke"}}]},"scopeSpans":[{"spans":[{"traceId":"'"$trace_id"'","spanId":"0102030405060708","name":"smoke-span","kind":2,"startTimeUnixNano":"'"$now"'000000000","endTimeUnixNano":"'"$now"'500000000"}]}]}]}'
  docker run --rm --network "$network" alpine:3.21.10 wget -q -O- --header 'Content-Type: application/json' \
    --post-data "$body" http://alloy:4318/v1/traces >/dev/null 2>&1 || true
}
ask_tempo() {
  curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" \
    "http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/tempo/api/traces/${trace_id}" || true
}

query='{container="'"$writer"'", level="INFO"} |= "mcp_tool_call" | json | line_format "{{.message}}" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | tool="smoke_tool"'
mention_query='{container="'"$writer"'", level=""} |= "/smoke/ERROR"'
url="http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/loki/loki/api/v1/query_range"

ask() {
  curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" --get "$url" \
    --data-urlencode "query=$1" --data-urlencode "since=10m" || true
}

# Grafana, Loki and Alloy take a while to come up and to pass the first line along.
for _ in $(seq 1 80); do
  result=$(ask "$query")
  mention=$(ask "$mention_query")
  send_metric
  send_trace
  trace=$(ask_tempo)
  metric=$(ask_prom 'smoke_metric_total{job="smoke"}')
  pi=$(ask_prom 'node_memory_MemTotal_bytes')
  limit=$(ask_prom '(container_spec_memory_limit_bytes > 0) * on(container_id) group_left(container) docker_container_info{container=~".*prometheus.*"}')
  if [[ "$result" == *'"tool":"smoke_tool"'* && "$mention" == *'/smoke/ERROR'* && "$metric" == *'"7"'* \
    && "$pi" == *'"result":[{'* && "$limit" == *'"result":[{'* && "$trace" == *'smoke-span'* ]]; then
    echo "Smoke test passed: the log lines were found by container, level and field, the pushed metric, the Pi's memory and a container's memory limit through the Prometheus data source, and the pushed trace by its ID through the Tempo data source"
    exit 0
  fi
  sleep 3
done

echo "Smoke test failed: the log lines, metrics or trace were not found through Grafana's data sources. Last answers: ${result:-<none>} ${mention:-<none>} ${metric:-<none>} ${pi:-<none>} ${limit:-<none>} ${trace:-<none>}" >&2
exit 1
