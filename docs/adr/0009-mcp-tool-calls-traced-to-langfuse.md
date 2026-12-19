# Every MCP tool call leaves a Langfuse trace and a log line, linked by a server trace ID

Enforced by: audit

MCP failures were invisible unless you SSHed into the Raspberry Pi, and calls from claude.ai weren't traced at all (#214). So every MCP tool call now leaves two records with the same fields: a structured log line on the API container's stdout and a Langfuse trace. The log line is there even when Langfuse is down or has no keys configured. The trace is what makes failures readable without SSH. Both are written through one telemetry sink port at the single point every tool passes through (`TelemetryFastMCP.call_tool`). Neither holds tool arguments or result content, and error messages are masked.

## Decisions

- **One trace per call.** Each call gets its own trace, so calls from any client, claude.ai included, can be read in Langfuse, not only those inside a traced Claude Code session ([what the trace holds](../backend/MCP_SERVER.md#tool-call-telemetry)). The observation's start is shifted, not backdated: the sink stays on the SDK's public API, because `start_observation` takes no start time (see the rejected backdating option below).
- **Tracing is optional.** Without Langfuse keys the API still runs and writes the log line, so a missing key, a revoked key or a Langfuse outage never breaks a tool call. The API has its own key pair, so it can be revoked without touching the hook's or the pickup run's ([secrets](../deployment/GITHUB_SECRETS.md)).
- **One error shape.** Every failed result is `{error: {code, message, details}}` with `isError` set. That covers Brain codes, `permission_denied`, `upstream_error` with `details.status`, and failures FastMCP raises (`validation_error`, `unknown_tool`, `internal_error`). The raised ones keep the message the Agent saw before.
- **Partial results.** A tool that gathers from several sources returns what it got plus the sources that failed (`vikunja_get_tasks`: `failed_projects`), and the call is recorded as `partial`. It is a full `upstream_error` only when nothing could be read.
- **Trace-ID link.** The server makes the trace ID (32 lowercase hex, W3C-compatible) before the call runs. A failed result carries it in `error.details.trace_id`, which the Stop hook records as `server_trace_id` on the ERROR observation. A successful result carries it in `_meta.trace_id`. Checked against Claude Code 2.1.341: its transcript keeps a result's `_meta` (and `structuredContent`) in the entry's `mcpMeta` when it talks to an MCP server directly. claude.ai's connector proxy, which is how Cockpit is reached, drops `_meta` and passes only `structuredContent` (checked 2026-12-11). So through the connector only failed calls can be linked to their trace. Successful calls are still traced, just not linked from the session. When a result has `structuredContent`, Claude Code also shows the model that JSON in place of the text block, which is why the Stop hook finds `details.trace_id` in the tool result's body.

## Considered options

- **Log lines only, shipped elsewhere later**: rejected for now. Reading them still needs SSH until #292 decides where logs go.
- **Langfuse only**: rejected. Langfuse being down or unconfigured would leave no record at all.
- **Backdating the observation through SDK internals** (as the Stop hook does): rejected for a long-running server. A private-API break would turn tracing off without anyone noticing.

## Consequences

- Clients that ignore `structuredContent` and `_meta` see the trace ID only in failed Brain results, whose text block is the same JSON.
- Successful calls made through the claude.ai connector can't be linked to their trace from the Claude Code session. Moving the trace ID into `structuredContent` would fix that, but it would put an extra field in every result the model reads and could break tools' output schemas, all to link calls that worked. `_meta.trace_id` stays for clients that reach the server directly.
