# Observability: Grafana, Loki, Prometheus, Tempo, Alloy

Logs of every production container, metrics of the API, the Pi and the containers, and a trace of every API request, read in Grafana, no SSH. Why this stack: [ADR 0014](../adr/0014-logs-in-grafana-loki-alloy.md) (logs), [ADR 0015](../adr/0015-metrics-pushed-to-prometheus-through-alloy.md) (metrics) and [ADR 0016](../adr/0016-api-traces-in-tempo-linked-to-logs.md) (traces).

| Container | Memory | Image                    | Reachable                                          |
| --------- | ------ | ------------------------ | -------------------------------------------------- |
| `grafana` | 256m   | `grafana/grafana:11.4.0` | `127.0.0.1:3000` on the Pi, through the tunnel     |
| `loki`    | 256m   | `grafana/loki:3.3.2`     | `observability_default` Docker network only        |
| `prometheus` | 384m | `prom/prometheus:v3.1.0` | `observability_default` Docker network only, no published port |
| `tempo`   | 384m   | `grafana/tempo:2.6.1`    | `observability_default` Docker network only, no published port |
| `alloy`   | 256m   | `grafana/alloy:v1.5.1`   | `observability_default` Docker network only        |

All five restart always. Data is in the named volumes `observability_grafana_data`, `observability_loki_data`, `observability_prometheus_data`, `observability_tempo_data` and `observability_alloy_data`, so a redeploy keeps it. Prometheus keeps 30 days (`--storage.tsdb.retention.time=30d`). Tempo keeps 14 days (`block_retention: 336h` in `tempo.yml`). Loki deletes logs older than 14 days (`retention_period` in `loki-config.yml`). It also rejects lines older than 7 days when they arrive (Loki's default `reject_old_samples_max_age: 168h`, not set in the file).

## Files

Everything lives in `observability/`: `loki/loki-config.yml`, `prometheus/prometheus.yml`, `tempo/tempo.yml`, `alloy/config.alloy`, `grafana/provisioning/datasources/` (Loki, uid `loki`; Prometheus, uid `prometheus`; Tempo, uid `tempo`), `grafana/provisioning/dashboards/dashboards.yml` and `grafana/dashboards/cockpit-overview.json` (the dashboard, read-only in Grafana: change the JSON in the repo) and `docker-compose.yml` (local use and the smoke test). Production runs the same files through `deployment-scripts/deploy-observability.sh`; image versions are pinned in both, change them together.

Alloy discovers every container through the Docker socket, labels each stream with `container` (its name) and `level` (`DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL` when the line starts with one, after an optional timestamp, or is one of the API's JSON lines; a level mentioned further on in a line doesn't count), and pushes it to Loki.

## Metrics

Prometheus only stores: it scrapes nothing and takes everything through remote write from Alloy (`--web.enable-remote-write-receiver`). Alloy collects four things:

| Source | How | Metrics |
| ------ | --- | ------- |
| The API | pushes OTLP over HTTP to `http://alloy:4318` every 15 s (`OTEL_EXPORTER_OTLP_ENDPOINT`, set by `deploy-api.sh`, which also joins the API to `observability_default`); the API has no metrics endpoint | `http_server_requests_total` (counter) and `http_server_request_duration_seconds` (histogram: `_bucket`, `_sum`, `_count`), labelled `http_route`, `http_request_method`, `http_response_status_code` |
| The Pi | Alloy's `prometheus.exporter.unix` on the host's `/proc`, `/sys` and `/` | `node_cpu_seconds_total`, `node_memory_*`, `node_filesystem_*`, `node_load*`, and where the hardware reports it `node_hwmon_temp_celsius` or `node_thermal_zone_temp` |
| Each container | Alloy's `prometheus.exporter.cadvisor` on the cgroups | `container_memory_working_set_bytes` (use) and `container_spec_memory_limit_bytes` (limit), labelled `container_id`; join `docker_container_info` for the name: `container_memory_working_set_bytes * on(container_id) group_left(container) docker_container_info` |
| Container names | Alloy scrapes its own `alloy_build_info` once per discovered container and renames it | `docker_container_info{container_id, container}` |

`http_route` is the route template (`/api/v1/users/{user_id}`), never the raw path; a request that matches no route is `unmatched`, so unknown paths add no series. Identifiers are never labels. cAdvisor runs on the cgroups with its Docker integration off (`docker_host` points nowhere) because that integration needs the overlay2 storage driver and finds no containers with Docker's containerd image store.

Export is asynchronous and bounded: the API aggregates in memory, a background thread exports with a 2 s timeout, and a slow or unreachable Alloy never delays a request. With `OTEL_EXPORTER_OTLP_ENDPOINT` empty (the default, also locally and in tests) nothing is exported. Metrics code: `cockpit-api/src/core/metrics.py`, called by `RequestContextMiddleware`.

The **Cockpit overview** dashboard shows the API's request rate, error rate (5xx share), duration p95 per route, requests by status, the Pi's CPU, memory, disk and temperature, and each container's memory use, limit and use against its limit.

## Traces

Each HTTP request to the API is one trace in Tempo. Its spans: the request (named `GET /route/{template}`) and, under it, the database, Redis and outgoing HTTP calls with their durations. The **trace ID is the request ID** in the logs and the `X-Request-ID` response header, so a header from a browser's network tab finds the trace: Grafana, **Explore**, Tempo, paste the ID. A request that ends in a 5xx or an unhandled error is marked as an error.

| Where | What |
| ----- | ---- |
| API to Alloy | OTLP over HTTP to `http://alloy:4318/v1/traces`, the same `OTEL_EXPORTER_OTLP_ENDPOINT` as the metrics; empty means nothing is exported |
| Alloy to Tempo | OTLP over gRPC to `tempo:4317`, on `observability_default` |
| Grafana to Tempo | the provisioned Tempo data source, `http://tempo:3200` |

Links, provisioned from the repo: on a log line from the API, the **Trace** link on its `request_id` field opens the trace (Loki derived field); in a trace, **Logs for this span** opens the lines that carry the trace ID (Tempo trace-to-logs).

What a span may hold is an allowlist in `cockpit-api/src/core/tracing.py`, applied in the exporter: method, route template, status code, database system and operation, peer host. Never SQL, URLs or query values, Redis commands, headers, cookies, bodies, events or error messages. Export is asynchronous and bounded (512 queued spans, 2 s timeout), so an unreachable Alloy never delays a request. Only a trace that starts with a request span is kept: background jobs and the SDKs' own HTTP calls make none.

**Where each kind of trace goes:** API requests go to Tempo; MCP tool calls and Claude Code sessions go to Langfuse ([ADR 0009](../adr/0009-mcp-tool-calls-traced-to-langfuse.md)). The API's tracer provider is private, not OpenTelemetry's global one that the Langfuse SDK uses, so the two never mix. An MCP call is also an HTTP request, so it appears in Tempo as a request span with its database and HTTP children, never with the tool's arguments or results.

## Reading logs

In Grafana, **Explore**, data source Loki. Examples:

- One container: `{container="cockpit_api_prod"}`
- Errors only: `{container="cockpit_api_prod", level="ERROR"}`
- The MCP tool-call lines ([ADR 0009](../adr/0009-mcp-tool-calls-traced-to-langfuse.md)) by their fields: `{container="cockpit_api_prod"} |= "mcp_tool_call" | json | line_format "{{.message}}" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | outcome="error"`; the fields are `tool`, `outcome`, `duration_ms`, `trace_id`, `error_code`, `http_status` and the rest of the record.

## Deploy

**Deploy Observability** (`deploy-observability.yml`, `workflow_dispatch` only, `production` environment) copies `deployment-scripts/deploy-observability.sh` and the `observability/` config to the Pi and runs the script there, apart from the API and the Apps. The script exits 1 with `GRAFANA_ADMIN_PASSWORD is not set` before touching Docker when the secret is missing or empty; there is no default password. Grafana runs with anonymous access and sign-up off. After 15 seconds it checks that Loki, Prometheus, Tempo, Alloy and Grafana still run, and fails the deploy with their last log lines otherwise. Grafana reads the admin password only when its volume is first created: to rotate it later, change the secret and run `docker exec grafana grafana cli admin reset-admin-password <password>` on the Pi.

## Run it locally

```bash
GRAFANA_ADMIN_PASSWORD=<password> make observability-up   # Grafana on http://localhost:3000, user admin
make observability-down                                   # stops it, keeps the data
```

Alloy reads the logs and the memory of every container of your local Docker and the metrics of your machine. To send the API's metrics, run it with `OTEL_EXPORTER_OTLP_ENDPOINT` pointing at Alloy (port 4318 is not published; join the network or publish it yourself).

## Smoke test

`make observability-smoke-test` (`scripts/observability-smoke-test.sh`) starts a throwaway stack with a random password, lets a container write an `mcp_tool_call` line in the API's JSON format and a line that only mentions `ERROR`, and polls Grafana's Loki data source API until a query by container, level and the `tool` field finds the first and a query for lines without a level finds the second. It also pushes an OTLP metric to Alloy from inside the stack's network and reads it, the Pi's memory (`node_memory_MemTotal_bytes`) and a container's memory limit back through Grafana's Prometheus data source. It also sends an OTLP trace to Alloy and reads it back by its ID through Grafana's Tempo data source. It removes the stack afterwards. The **Observability Checks** workflow runs it on PRs that change `observability/**`, the script or the workflow; the check is not required.

## Maintainer's steps

An agent can't do these. In order:

1. Add the secret: `gh secret set GRAFANA_ADMIN_PASSWORD --env production` ([secrets](GITHUB_SECRETS.md)).
2. Add a public hostname to the Cloudflare Tunnel (Zero Trust dashboard) for the Grafana subdomain, service `http://localhost:3000`.
3. Run **Deploy Observability** from `master` (Actions tab, or `gh workflow run deploy-observability.yml`).
4. After a day, on the Pi: `docker stats --no-stream` and `free -h`. Prometheus (384m), Tempo (384m) and Alloy (256m, now with the exporters) are starting values too. Raise a container's `--memory` in `deploy-observability.sh` (and the table above and in [`PRODUCTION_STACK.md`](PRODUCTION_STACK.md)) if it nears its cap, or lower it when it uses far less than half.
5. Check the cgroup memory limits apply ([`PRODUCTION_STACK.md`](PRODUCTION_STACK.md)).
