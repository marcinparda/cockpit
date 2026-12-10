# Every MCP tool call leaves a Langfuse trace and a log line, linked by a server trace ID

MCP failures were invisible unless you SSHed into the Raspberry Pi, and calls from claude.ai weren't traced at all (#214). So every MCP tool call now leaves two records with the same fields: a structured log line on the API container's stdout and a Langfuse trace. The log line is there even when Langfuse is down or has no keys configured. The trace is what makes failures readable without SSH. Both are written through one telemetry sink port at the single point every tool passes through (`TelemetryFastMCP.call_tool`). Neither holds tool arguments or result content, and error messages are masked.

## Decisions

- **One trace per call.** A `tool` observation named after the tool, on a trace named after the tool and tagged `mcp`, with the user id and OAuth client as trace attributes and the log line's fields as metadata. The level is `ERROR` for failures and `WARNING` for `partial`. The SDK exports in a background thread, so recording never waits on the network. The observation starts when the call is recorded and lasts the call's duration, so the latency in Langfuse is right and the start is late by that same duration. That keeps the sink on the SDK's public API (`start_observation` has no start time).
- **Tracing is optional.** Without `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` the sink writes only the log line. A Langfuse error is logged and never changes the tool result. The API has its own key pair (repo secrets `API_LANGFUSE_PUBLIC_KEY` / `API_LANGFUSE_SECRET_KEY`), so it can be revoked without touching the hook's or the pickup run's.
- **One error shape.** Every failed result is `{error: {code, message, details}}` with `isError` set. That covers Brain codes, `permission_denied`, `upstream_error` with `details.status`, and failures FastMCP raises (`validation_error`, `unknown_tool`, `internal_error`). The raised ones keep the message the Agent saw before.
- **Partial results.** A tool that gathers from several sources returns what it got plus the sources that failed (`vikunja_get_tasks`: `failed_projects`), and the call is recorded as `partial`. It is a full `upstream_error` only when nothing could be read.
- **Trace-ID link.** The server makes the trace ID (32 lowercase hex, W3C-compatible) before the call runs. A failed result carries it in `error.details.trace_id`, which the Stop hook records as `server_trace_id` on the ERROR observation. A successful result carries it in `_meta.trace_id`. Checked against Claude Code 2.1.341: its transcript keeps a result's `_meta` (and `structuredContent`) in the entry's `mcpMeta`, so a hook can read the trace ID of a successful call too. When a result has `structuredContent`, Claude Code also shows the model that JSON in place of the text block, which is why the Stop hook finds `details.trace_id` in the tool result's body.

## Considered options

- **Log lines only, shipped elsewhere later**: rejected for now. Reading them still needs SSH until #292 decides where logs go.
- **Langfuse only**: rejected. Langfuse being down or unconfigured would leave no record at all.
- **Backdating the observation through SDK internals** (as the Stop hook does): rejected for a long-running server. A private-API break would turn tracing off without anyone noticing.

## Consequences

- Clients that ignore `structuredContent` and `_meta` see the trace ID only in failed Brain results, whose text block is the same JSON.
- Not yet verified: whether claude.ai's connector proxy passes `_meta` through. It does pass `structuredContent`.
