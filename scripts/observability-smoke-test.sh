#!/usr/bin/env bash
# Smoke test of the logs and metrics stack (docs/deployment/OBSERVABILITY.md): starts observability/docker-compose.yml,
# lets a container write an MCP tool-call line in the API's JSON format and a line that only mentions a level,
# and reads them back through Grafana's Loki data source: the first by container, level and a field, the second
# without a level. It also sends an OTLP metric to Alloy and reads it, the Pi's memory and a container's memory limit
# back through Grafana's Prometheus data source, and sends an OTLP trace and reads it back by its ID through Grafana's
# Tempo data source. It also sends a browser error to the public Faro receiver, as an App would, reads it back through
# the Loki data source and checks that a request from another origin, an oversized one and a flood are rejected. Needs Docker. Leaves nothing running or on disk.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export GRAFANA_PORT="${GRAFANA_PORT:-3300}"
export FARO_PORT="${FARO_PORT:-12300}"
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

# A browser error, as the Faro Web SDK sends it, from an App's origin.
faro_marker="smoke-browser-error-$(openssl rand -hex 6)"
faro_url="http://127.0.0.1:${FARO_PORT}/collect"
send_browser_error() {
  local now
  now=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
  curl -s -o /dev/null --max-time 5 -X POST "$faro_url" -H 'Origin: https://login.parda.me' -H 'Content-Type: application/json' \
    -d '{"meta":{"app":{"name":"login","version":"smoke"}},"exceptions":[{"type":"Error","value":"'"$faro_marker"'","timestamp":"'"$now"'"}]}' || true
}
faro_query='{container="faro"} |= "'"$faro_marker"'"'

query='{container="'"$writer"'", level="INFO"} |= "mcp_tool_call" | json | line_format "{{.message}}" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | tool="smoke_tool"'
mention_query='{container="'"$writer"'", level=""} |= "/smoke/ERROR"'
url="http://127.0.0.1:${GRAFANA_PORT}/api/datasources/proxy/uid/loki/loki/api/v1/query_range"

ask() {
  curl -s --max-time 5 -u "admin:${GRAFANA_ADMIN_PASSWORD}" --get "$url" \
    --data-urlencode "query=$1" --data-urlencode "since=10m" || true
}

# The receiver turns away a request from another origin (403), an oversized one (413) and, past its rate limit, a flood (429).
check_faro_rejections() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X POST "$faro_url" -H 'Origin: https://evil.example' -d '{}')
  [[ "$code" == 403 ]] || { echo "Smoke test failed: a request from another origin got $code, not 403" >&2; exit 1; }
  code=$(head -c 100000 /dev/zero | tr '\0' a | curl -s -o /dev/null -w '%{http_code}' --max-time 5 -X POST "$faro_url" \
    -H 'Origin: https://login.parda.me' --data-binary @-)
  [[ "$code" == 413 ]] || { echo "Smoke test failed: an oversized payload got $code, not 413" >&2; exit 1; }
  local flood=""
  for _ in $(seq 1 80); do
    flood+=$(curl -s -o /dev/null -w '%{http_code} ' --max-time 5 -X POST "$faro_url" -H 'Origin: https://login.parda.me' -d '{}')
  done
  [[ "$flood" == *429* ]] || { echo "Smoke test failed: 80 quick requests were not rate limited: $flood" >&2; exit 1; }
}

# Grafana, Loki and Alloy take a while to come up and to pass the first line along.
for _ in $(seq 1 80); do
  result=$(ask "$query")
  mention=$(ask "$mention_query")
  send_metric
  send_trace
  send_browser_error
  browser_error=$(ask "$faro_query")
  trace=$(ask_tempo)
  metric=$(ask_prom 'smoke_metric_total{job="smoke"}')
  pi=$(ask_prom 'node_memory_MemTotal_bytes')
  limit=$(ask_prom '(container_spec_memory_limit_bytes > 0) * on(container_id) group_left(container) docker_container_info{container=~".*prometheus.*"}')
  if [[ "$result" == *'"tool":"smoke_tool"'* && "$mention" == *'/smoke/ERROR'* && "$metric" == *'"7"'* \
    && "$pi" == *'"result":[{'* && "$limit" == *'"result":[{'* && "$trace" == *'smoke-span'* && "$browser_error" == *"$faro_marker"* ]]; then
    check_faro_rejections
    echo "Smoke test passed: the log lines were found by container, level and field, the pushed metric, the Pi's memory and a container's memory limit through the Prometheus data source, and the pushed trace by its ID through the Tempo data source, the browser error through the Loki data source, and the receiver's rejection of another origin, an oversized payload and a flood"
    exit 0
  fi
  sleep 3
done

echo "Smoke test failed: the log lines, metrics or trace were not found through Grafana's data sources. Last answers: ${result:-<none>} ${mention:-<none>} ${metric:-<none>} ${pi:-<none>} ${limit:-<none>} ${trace:-<none>} ${browser_error:-<none>}" >&2
exit 1
