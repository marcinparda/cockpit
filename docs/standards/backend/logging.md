## Logging

### One JSON Object Per Line, on Stdout
Enforced by: test (cockpit-api/src/tests/common/test_request_logging.py)

`configure_logging()` (`src/core/logging.py`, called from `main.py`) sends every log line to stdout as one JSON object with `time`, `level`, `logger` and `message`. `extra=` fields are added as keys, so never pass a name that clashes with a `LogRecord` field such as `name` (ruff G101 catches it). An exception goes into one `exception` string, stack trace included. uvicorn's own lines are JSON too; its access log is off, because it writes the raw URL with its query values. The API doesn't talk to a log store.

### The Request ID Is the OpenTelemetry Trace ID
Enforced by: test (cockpit-api/src/tests/common/test_request_logging.py)

`RequestContextMiddleware` runs each HTTP request in a span of a private, exporter-less `TracerProvider`, so the ID exists even when nothing is exported. Every line logged during the request carries it as `request_id`, concurrent requests never share one, and the response returns it in `X-Request-ID` (exposed to browsers through CORS, which is the outermost middleware so even a 401 or 500 carries it). Don't pass the ID around by hand.

The MCP tool-call line keeps its own server-made `trace_id`, which is the Langfuse trace ID ([ADR 0009](../../adr/0009-mcp-tool-calls-traced-to-langfuse.md)). The line also carries `request_id` when the tool runs inside the HTTP request's context.

### Unhandled Errors
Enforced by: test (cockpit-api/src/tests/common/test_request_logging.py)

`RequestContextMiddleware` logs an unhandled error once, with its stack trace, and answers `500 {"detail": "Internal Server Error"}`. Handled errors (Brain errors, `HTTPException`) are not logged as errors. The stack trace is masked (`src/common/redaction.py`: emails, tokens, SQL parameters and the like).

### Log Only an Allowlist
Enforced by: test (cockpit-api/src/tests/common/test_request_logging.py), review

The request line holds method, route template (never the raw path), status and duration. Never log bodies, query values, SQL parameters, authorization headers, cookies, tokens, passwords or email addresses, in the request line or in new log calls.

### Container Startup Lines Are JSON Too
Enforced by: review

`entrypoint.sh` writes its own lines as JSON, and pipes Alembic's output through `scripts/json_lines.py`, so nothing the container prints to stdout is plain text. A new `echo` there breaks the rule.
