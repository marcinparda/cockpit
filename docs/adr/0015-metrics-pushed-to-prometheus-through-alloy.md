# Metrics are pushed to Prometheus through Alloy and shown in Grafana

Enforced by: review

Part of #414, after [ADR 0014](0014-logs-in-grafana-loki-alloy.md). The owner wanted the API's request rate, errors and duration, the Pi's CPU, memory, disk and temperature, and each container's memory against its limit in one dashboard instead of `docker stats` over SSH (#417).

## Decisions

- **The API pushes OTLP to Alloy; it has no metrics endpoint.** OpenTelemetry's SDK aggregates in memory and a background thread exports every 15 s with a 2 s timeout, so export is asynchronous and bounded, and an unreachable Alloy never delays a request. With no endpoint configured nothing is created.
- **Alloy is the only collector and writes to Prometheus by remote write.** Prometheus scrapes nothing. It is one instance, 384m as a starting value, 30 days of retention, no published port.
- **Alloy reads the Pi and the containers itself** (`prometheus.exporter.unix`, `prometheus.exporter.cadvisor`), with no node-exporter or cAdvisor containers.
- **Low cardinality.** Endpoints are labelled by route template, an unmatched request is `unmatched`; identifiers are never labels.
- **The dashboard is provisioned from the repo** and read-only in Grafana.

## Considered options

- **A `/metrics` endpoint on the API scraped by Prometheus**: rejected, it would add a public (or network-reachable) endpoint and a scrape job.
- **VictoriaMetrics**: lighter, rejected for the same reason as in ADR 0014.
- **cAdvisor's Docker integration**: rejected, it finds no containers with Docker's containerd image store; the cgroup view plus a name map works with both.

## Consequences

- Alloy now also reads the host's `/proc`, `/sys`, `/` and `/var/lib/docker` read-only, next to the Docker socket.
- Container names come from `docker_container_info`, a series made by scraping Alloy's own build metric once per container; dashboard queries join on `container_id`.
