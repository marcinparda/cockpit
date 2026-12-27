# Observability: Grafana, Loki, Alloy

Logs of every production container, read and filtered in Grafana, no SSH. Why this stack: [ADR 0014](../adr/0014-logs-in-grafana-loki-alloy.md). Metrics and traces come in later tickets of #414.

| Container | Memory | Image                    | Reachable                                          |
| --------- | ------ | ------------------------ | -------------------------------------------------- |
| `grafana` | 256m   | `grafana/grafana:11.4.0` | `127.0.0.1:3000` on the Pi, through the tunnel     |
| `loki`    | 256m   | `grafana/loki:3.3.2`     | `observability_default` Docker network only        |
| `alloy`   | 256m   | `grafana/alloy:v1.5.1`   | `observability_default` Docker network only        |

All three restart always. Data is in the named volumes `observability_grafana_data`, `observability_loki_data` and `observability_alloy_data`, so a redeploy keeps it. Loki deletes logs older than 14 days (`retention_period` in `loki-config.yml`). It also rejects lines older than 7 days when they arrive (Loki's default `reject_old_samples_max_age: 168h`, not set in the file).

## Files

Everything lives in `observability/`: `loki/loki-config.yml`, `alloy/config.alloy`, `grafana/provisioning/datasources/loki.yml` (the Loki data source, uid `loki`) and `docker-compose.yml` (local use and the smoke test). Production runs the same files through `deployment-scripts/deploy-observability.sh`; image versions are pinned in both, change them together.

Alloy discovers every container through the Docker socket, labels each stream with `container` (its name) and `level` (`DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL` when the line starts with one, after an optional timestamp, or is one of the API's JSON lines; a level mentioned further on in a line doesn't count), and pushes it to Loki.

## Reading logs

In Grafana, **Explore**, data source Loki. Examples:

- One container: `{container="cockpit_api_prod"}`
- Errors only: `{container="cockpit_api_prod", level="ERROR"}`
- The MCP tool-call lines ([ADR 0009](../adr/0009-mcp-tool-calls-traced-to-langfuse.md)) by their fields: `{container="cockpit_api_prod"} |= "mcp_tool_call" | json | line_format "{{.message}}" | regexp "mcp_tool_call (?P<payload>\\{.*\\})" | line_format "{{.payload}}" | json | outcome="error"`; the fields are `tool`, `outcome`, `duration_ms`, `trace_id`, `error_code`, `http_status` and the rest of the record.

## Deploy

**Deploy Observability** (`deploy-observability.yml`, `workflow_dispatch` only, `production` environment) copies `deployment-scripts/deploy-observability.sh` and the `observability/` config to the Pi and runs the script there, apart from the API and the Apps. The script exits 1 with `GRAFANA_ADMIN_PASSWORD is not set` before touching Docker when the secret is missing or empty; there is no default password. Grafana runs with anonymous access and sign-up off. After 15 seconds it checks that Loki, Alloy and Grafana still run, and fails the deploy with their last log lines otherwise. Grafana reads the admin password only when its volume is first created: to rotate it later, change the secret and run `docker exec grafana grafana cli admin reset-admin-password <password>` on the Pi.

## Run it locally

```bash
GRAFANA_ADMIN_PASSWORD=<password> make observability-up   # Grafana on http://localhost:3000, user admin
make observability-down                                   # stops it, keeps the data
```

Alloy reads the logs of every container of your local Docker.

## Smoke test

`make observability-smoke-test` (`scripts/observability-smoke-test.sh`) starts a throwaway stack with a random password, lets a container write an `mcp_tool_call` line in the API's JSON format and a line that only mentions `ERROR`, and polls Grafana's Loki data source API until a query by container, level and the `tool` field finds the first and a query for lines without a level finds the second. It removes the stack afterwards. The **Observability Checks** workflow runs it on PRs that change `observability/**`, the script or the workflow; the check is not required.

## Maintainer's steps

An agent can't do these. In order:

1. Add the secret: `gh secret set GRAFANA_ADMIN_PASSWORD --env production` ([secrets](GITHUB_SECRETS.md)).
2. Add a public hostname to the Cloudflare Tunnel (Zero Trust dashboard) for the Grafana subdomain, service `http://localhost:3000`.
3. Run **Deploy Observability** from `master` (Actions tab, or `gh workflow run deploy-observability.yml`).
4. After a day, on the Pi: `docker stats --no-stream` and `free -h`. Raise a container's `--memory` in `deploy-observability.sh` (and the table above and in [`PRODUCTION_STACK.md`](PRODUCTION_STACK.md)) if it nears its cap, or lower it when it uses far less than half.
5. Check the cgroup memory limits apply ([`PRODUCTION_STACK.md`](PRODUCTION_STACK.md)).
