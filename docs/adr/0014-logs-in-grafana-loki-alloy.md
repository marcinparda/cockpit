# Container logs go to Loki through Alloy and are read in Grafana

Enforced by: review

Reading production logs meant SSH into the Raspberry Pi (#415, part of #414, which decides #292). So Grafana, Loki and Alloy run on the Pi, deployed by their own manual workflow, and the owner reads and filters the logs of every container in Grafana. Metrics and traces are later tickets of #414 and are not part of this decision.

## Decisions

- **Grafana, Loki, Alloy, one instance each, local disk.** Loki runs as a single binary with filesystem storage and a 14-day retention (the compactor deletes older chunks). No object storage, no clustering. Starting memory limits: 256m each.
- **Alloy is the only collector.** It reads every container's logs through the Docker socket (mounted read-only) and pushes them to Loki. Promtail is not used: it reached end of life on 2026-03-02. Labels stay low-cardinality: `container` and `level`; fields inside a line (the MCP tool-call line's `tool`, `outcome`) are parsed at query time with `| json`, never labels.
- **Only Grafana is reachable.** It binds `127.0.0.1:3000` and gets its own subdomain through the existing Cloudflare Tunnel, with its own login: anonymous access and sign-up are off, and the admin password is a secret with no default (a missing one fails the deploy). Loki and Alloy publish no port.
- **Prod uses `docker run`, the repo uses compose for local runs.** Production keeps its `docker run` scripts; `observability/docker-compose.yml` starts the same images and files locally and in the smoke test. Both pin the same image versions.
- **Data survives a redeploy** in named volumes; the config files are bind-mounted from the repo copy on the Pi.

## Considered options

- **VictoriaMetrics family (VictoriaLogs and friends)**: lighter on memory. Rejected: the maintainer prefers the widely known Grafana stack, which #414 continues with metrics and traces.
- **OpenObserve**: one application for all signals. Rejected for the same reason: less widely known, and a second UI to learn.
- **A hosted service (Grafana Cloud, Datadog, ...)**: rejected. Telemetry stays on the Pi.
- **A custom dashboard App in Cockpit**: rejected. It would rebuild log search, filtering and retention that Loki and Grafana already do.
- **Promtail**: rejected, end of life.

## Consequences

- Alloy holds the Docker socket, which is root-equivalent on the Pi. It is read-only, runs a pinned image and is not reachable from outside, but a compromised Alloy could read every container's environment through the API.
- The stack costs about 768m of the Pi's 3.7 GiB at its limits. The limits are guesses until measured: see the maintainer's steps in [observability](../deployment/OBSERVABILITY.md).
- Logs are not backed up; they are for debugging, and 14 days are enough.
