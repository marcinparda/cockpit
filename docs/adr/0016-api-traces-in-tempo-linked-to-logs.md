# API traces go to Tempo through Alloy and link to logs in Grafana

Enforced by: test (`cockpit-api/src/tests/common/test_request_traces.py`, `scripts/observability-smoke-test.sh`)

Part of #414, after [ADR 0014](0014-logs-in-grafana-loki-alloy.md) and [ADR 0015](0015-metrics-pushed-to-prometheus-through-alloy.md). The owner wanted to open a slow or failed request in Grafana and see its database, Redis and outgoing HTTP calls (#418).

## Decisions

- **The API pushes traces over OTLP to Alloy, which passes them to Tempo.** Tempo is one instance, 384m as a starting value, 14 days of local-disk retention, no published port. Export is asynchronous (a batch processor), bounded (512 queued spans, then spans are dropped, 2 s timeout) and off when `OTEL_EXPORTER_OTLP_ENDPOINT` is empty.
- **The trace ID is the request ID** that the logs and `X-Request-ID` already carry. Grafana links a log line to its trace (a Loki derived field on `request_id`) and a trace to its logs (Tempo's trace-to-logs), both provisioned from the repo.
- **Span attributes are an allowlist**, applied in the exporter: method, route template, status, database system and operation, peer host. No SQL, URL, query value, Redis command, header, body, event or status text leaves the process.
- **A private tracer provider, never the global one.** The Langfuse SDK is built on OpenTelemetry and attaches to the global provider; keeping ours separate means API spans never reach Langfuse and MCP traces never reach Tempo. Only a trace that starts with a request span is sampled, so background work and the SDKs' own HTTP calls make none.

## Considered options

- **Setting the global provider and filtering in Langfuse's processor**: rejected, one wrong filter would send API spans to Langfuse.
- **Recording `db.statement`**: rejected, statements can carry literals; the operation and the span's duration answer "which query is slow".

## Consequences

- Two more dependencies per instrumented library (`opentelemetry-instrumentation-sqlalchemy`, `-redis`, `-httpx`).
- A new instrumented client needs its attributes checked against the allowlist.
