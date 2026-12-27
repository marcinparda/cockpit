# MCP Server

> If you need info about adding MCP tools or resources — read this file.

MCP server mounted at `/mcp` (Streamable HTTP). Auth: `Authorization: Bearer <token>` where token is a valid (not expired, not revoked) OAuth access token (`MCPOAuthMiddleware` in `src/services/mcp/auth.py`). There is no static API key. Anything else gets 401 with `WWW-Authenticate: Bearer resource_metadata=...` so clients can find the OAuth flow.

## Permissions

Same model as REST (ADR 0002): a check at the door plus a Feature/Action check on every tool and resource. Permissions follow the **user** who owns the OAuth token, not the token (no OAuth `scope` strings). Admin users pass every check; inactive users pass none (both rules live in `permissions_service.has_user_permission`, shared with `require_permission`).

- **Door:** `MCPOAuthMiddleware` resolves the token to its `user_id`. A valid token whose user is not Admin and lacks (`mcp`, `read`) gets **403** before any MCP message is handled (inactive users too, Admins included). If the token or permission lookup itself fails (e.g. database down), the reply is **503**, never 401/403, so clients do not mistake an outage for a bad token. The user id is stored in the ASGI scope (`MCP_USER_SCOPE_KEY`), so it is per request, never per MCP session.
- **Per tool / resource:** every tool declares exactly one (`Feature`, `Action`) with `@requires(Features.X, Actions.Y)` from `src/services/mcp/permissions.py`, placed directly under `@mcp.tool(...)`. Resources use `@requires_resource(...)` under `@mcp.resource(...)`. A denied tool call returns an `isError` result `permission denied: <feature>.<action>` without running the tool; a denied resource read raises. With no resolved user the check fails closed. An upstream HTTP error (Actual, Vikunja, Serper) from a tool returns an `isError` result `{error: {code: "upstream_error", message, details: {status}}}`; the message holds only the status, never the upstream body.
- **Guard test:** `src/tests/mcp/test_permissions.py` fails when any registered tool or resource has no declared permission.

| Tools | Feature | Action |
|---|---|---|
| `actual_*` | `actual` | list/search → `read`; create, batch create → `create`; update → `update`; delete → `delete` |
| `vikunja_*` | `vikunja` | list/get → `read`; create → `create`; update, assign, remove assignee → `update`; delete → `delete` |
| `get_cv_base_preset`, `preview_cv_preset`, `search_company` | `cv` | `read` |
| `save_cv_preset` | `cv` | `create` |
| `year_goals_*` | `year_goals` | list/get → `read`; `year_goals_create` → `create`; add to month, set month, set step, drop → `update` |
| `brain_*` tools, `brain://` resources | `brain` | read tools and resources → `read`; `brain_create_note` → `create`; `brain_update_note`, `brain_patch_note`, `brain_append_to_section` → `update`; `brain_delete_note` → `delete` |

`brain_batch` declares `update` and additionally requires `create` when the batch has a `create` op and `delete` when it has a `delete` op, so it needs the strictest action its operations can perform.

Tools registered in `src/services/mcp/tools/`: `budget`, `tasks`, `cv`, `year_goals`, `brain`.
Resources registered in `src/services/mcp/resources/`: `brain`.

When adding MCP tools: add a `register_*_tools(mcp)` call in `src/services/mcp/server.py`, and declare the tool's permission (see Permissions). Tool descriptions are graded by the tool-selection Eval (`make eval`, [`EVALS.md`](EVALS.md)); it picks up new and changed tools with no extra step.

## Tool-call telemetry

Every MCP tool call writes one structured log line to the API container's stdout (`mcp_tool_call {json}` from logger `src.services.mcp.telemetry`, wrapped in the API's JSON log line; see [logging standards](../standards/backend/logging.md)) and, when Langfuse keys are set, sends one Langfuse trace with the same fields ([ADR 0009](../adr/0009-mcp-tool-calls-traced-to-langfuse.md)). `mcp` in `server.py` is a `TelemetryFastMCP` (`src/services/mcp/telemetry.py`) whose `call_tool` wraps every tool, so a new tool is covered without opting in.

- **Fields:** `tool`, `client_id`, `client_name` (the OAuth client of the Access token), `user_id`, `duration_ms`, `outcome`, `trace_id`, `error_code`, `http_status`, `error_message`. `MCPOAuthMiddleware` stores the client as `{"id", "name"}` in the request scope (`MCP_CLIENT_SCOPE_KEY`) next to the user id.
- **Outcomes today:** `ok`; `partial` for a `vikunja_get_tasks` call across all Projects where some Projects failed (the result is `{tasks, failed_projects: [{project_id, status}]}`; if every Project fails, or the Project list fails, it is an `upstream_error` result); `tool_error` for `isError` results (the code and status come from `{error: {code, details: {status}}}`, e.g. brain codes, `permission_denied` and `upstream_error`) and for exceptions (`upstream_error` with the HTTP status for upstream HTTP errors that escape the tool, else `internal_error` / `unknown_tool` / `cancelled`); `validation_error` for argument-validation failures.
- **No personal data:** no tool arguments and no result content. Messages of raised exceptions hold only the HTTP status or the exception class; validation messages list failing argument names and error types only. Error messages pass through `mask()`, which replaces emails, phone numbers, IBANs, card numbers and bearer/API tokens.
- **Trace ID:** the wrapper makes a trace ID (32 lowercase hex) per call. A failed result carries it in `error.details.trace_id`, a successful one in `_meta.trace_id` (claude.ai's connector drops `_meta`, so only direct clients see it). Failures FastMCP raises (`validation_error`, `unknown_tool`, `internal_error`) come back in the same `{error: {code, message, details}}` shape, with the message the Agent saw before. The Stop hook links a failed call in a Claude Code session to the server trace ([`projects/langfuse/`](../projects/langfuse/README.md)).
- **Sink port:** the wrapper writes through `TelemetrySink` (`record(ToolCallRecord)`); swap it with `telemetry.set_sink(...)` (tests use a recording fake). A failing sink is logged and never changes the tool result or raises. At startup `main.py` sets `build_sink(...)`: the `LogLineSink` alone, or with both Langfuse keys a `FanOutSink` of the log line and a `LangfuseSink`, each isolated from the other's errors.
- **Langfuse:** settings `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST` (empty means the EU cloud); production sets them from GitHub secrets: the key pair from the `production` environment, the host from repo level ([secrets](../deployment/GITHUB_SECRETS.md)). One `tool` observation per call on the call's trace ID, named after the tool, tagged `mcp`, with user id and OAuth client on the trace and the record's fields as metadata. The level is `ERROR` for failures and `WARNING` for `partial`. The observation starts when the call is recorded and lasts the call's duration, so its latency is right and its start is late by that duration. Export runs in the SDK's background thread, so an unreachable Langfuse doesn't slow a call. Tests use a real client with an in-memory span exporter, so no account is needed.
- Tests: `src/tests/mcp/test_telemetry.py`. MCP resources are not covered.

## OAuth client registration

`POST /oauth/clients` (dynamic client registration, RFC 7591) stays open, because claude.ai and Claude Code register without a secret. Instead, every `redirect_uris` entry must pass the **redirect URI allowlist** (`_validate_redirect_uris` in `src/services/oauth/service.py`), otherwise the whole request is rejected with HTTP 400 and `{"error": "invalid_redirect_uri", "error_description": ...}`:

- `https` with a host exactly in `OAUTH_ALLOWED_REDIRECT_HOSTS` (comma-separated setting, default `claude.ai,claude.com`; any path), or
- `http` with host `localhost` or `127.0.0.1` (any port, any path; loopback redirect per RFC 8252, always allowed).

Rejected: other hosts, `http` to non-loopback hosts, subdomain/lookalike hosts (`claude.ai.evil.com`), userinfo (`claude.ai@evil.com`), non-http(s) schemes (`javascript:`, `data:`, custom) and any URI with a fragment. Hosts are compared exactly on the parsed hostname, never by substring or prefix.

Why: without it an attacker could register a client pointing at their own site and phish the owner through the real login page. Clients registered before the allowlist are not migrated; they are still checked against their stored URIs at authorize time.

## OAuth token storage and rotation

Authorization codes, access tokens and refresh tokens are random 32-48 byte values, so they are stored as plain **SHA-256 hex** (no salt, no slow hash): columns `code_hash`, `token_hash`, `refresh_token_hash`. The raw value exists only in the response to the client. `oauth/repository.py` hashes every incoming value (`_hash_secret`) before each lookup, so callers, including `MCPOAuthMiddleware`, pass raw values and never see a hash. Migration `c9d0e1f2a3b4` hashed existing rows in place, so tokens issued earlier keep working; its downgrade deletes all tokens and codes, because hashes cannot be reversed.

- **Single use.** Marking a code used (`consume_authorization_code`) and rotating out a refresh token (`revoke_refresh_token`) are each one conditional `UPDATE ... WHERE is_used = false` / `refresh_token_is_revoked = false`. Only the request that changed the row continues; with two concurrent requests exactly one succeeds.
- **Grant id.** Every access token row carries a `grant_id`: the id of the authorization code it came from, inherited by every refresh of that chain. Rows that predate the migration are each their own grant.
- **Code reuse.** Presenting a used code returns `invalid_grant` and revokes every token of that code's grant.
- **Refresh rotation and reuse.** Each refresh revokes the presented access/refresh pair and issues a new one in the same grant. Presenting an already-rotated refresh token returns `invalid_grant` and revokes the whole grant, including the newest pair.
- **Client binding.** The `refresh_token` grant requires `client_id` (HTTP 400 `invalid_request` without it) and it must match the token's client, otherwise `invalid_grant`. A mismatch does not revoke anything.

Known gap: a code reuse that races the first exchange can revoke the grant before the winner stored its tokens, so those tokens survive. A later replay of the code revokes them.

## Tool contracts

- **Annotations on every tool.** Each tools module defines presets and passes one to `@mcp.tool(annotations=...)`: read (read-only, closed world) for list/search/get/preview; write (not destructive, not idempotent) for creates and assigns; destructive for updates, deletes and unassigns. `search_company` is a read with open world (it hits the web); `save_cv_preset` is destructive and idempotent (same name overwrites).
- **Fixed value sets are `Literal` parameters**, so they reach the input schema as enums (e.g. `vikunja_get_tasks` `sort_by`/`order_by`, `brain_get_links` `direction`).
- **Descriptions state what the tool really returns**, including surprises: Actual creates return `{"message": "ok"}` (not IDs), `actual_search_transactions` swaps category IDs for names, `vikunja_get_tasks` without `project_id` pages and sorts per project and skips projects that error, `save_cv_preset` overwrites a preset whose name slug matches and drops unknown section keys.
- **`actual_update_transaction` `payee_name`:** Actual treats `payee_name` as create-only, so the tool resolves the name to a payee ID through `services/actual/service.resolve_payee_id` (case-insensitive match over `/payees`, skipping transfer payees, i.e. those with `transfer_acct`, else `POST /payees`) and sends `payee` in the PATCH.
- **Every tool declares a permission** with `@requires` (see Permissions).
- Tests drive the server through an in-memory MCP client session (`src/tests/mcp/conftest.py` runs them as an Admin; edit `mcp_grants` to test denials): `src/tests/mcp/test_brain_tools.py`, `src/tests/mcp/test_integration_tools.py` (Actual HTTP faked with `respx`).

## Year goals tools

Tools in `tools/year_goals.py`, on top of the same `year_goals` service as the REST API, so totals, state, Pace and successful months match the App. Each call acts as the OAuth token's user and reaches only that user's goals (another user's goal is `not_found`). Service errors come back as `isError` results `{error: {code, message}}` with code `not_found`, `conflict` or `invalid_input` (e.g. a future month, an average that is "added to", a month without amount or note, a goal without a target).

| Tool | Use for |
|---|---|
| `year_goals_list` | A year's goals with `total`, `achieved`, `pace`, `successful_months`, state flags; no month details |
| `year_goals_get` | One goal, with its `months` (`{month, amount, note}`) and steps |
| `year_goals_add_to_month` | **Adds** an amount to a month (counters, monthly goals); not idempotent |
| `year_goals_set_month` | **Sets** a month's amount and/or note (omitted keeps, empty note clears); idempotent; the way to give an average its value |
| `year_goals_set_step` | Ticks a step off or unticks it (`done`); idempotent |
| `year_goals_create` | Creates a goal of any type, with its starting amount or steps; `category` is a name, reused or created; not idempotent |
| `year_goals_drop` | Drops a goal with an optional reason; its history stays |

Editing, copying, taking back and deleting goals are not tools. Tests: `src/tests/mcp/test_year_goals_tools.py` (over the fake store of the Year goals route tests).

## Brain tools

Brain notes are Markdown files in `BRAIN_NOTES_PATH` (an Obsidian vault). The app only reads/writes files — **no git commit/push/pull anywhere**; syncing is handled outside the app. Tools live in `tools/brain.py`, logic in `src/services/brain/`.

| Tool | Use for |
|---|---|
| `brain_query_notes` | Bulk metadata read: `folder` (recursive prefix), `type`, `where` conditions (`eq/neq/in/exists/missing/lt/gt/contains`), `fields` projection, `limit` (default 50, max 500) + `cursor`. Returns `{items, next_cursor, total}` |
| `brain_list_notes` | Same engine, no conditions (kept for compatibility); default fields path/title/type |
| `brain_get_note` | One note: body, `properties` (all frontmatter except title, tags, type and aliases), `version`, timestamp sources |
| `brain_search_notes` | FTS5 over title, body and frontmatter values |
| `brain_resolve` / `brain_get_links` | Obsidian-style link resolution; out/in links incl. links inside frontmatter values. `brain_get_links` returns `outgoing`/`incoming` grouped by relation (`{relation: [links]}`; relation = frontmatter key, or `body` for plain mentions); optional `relation` filters both directions. Vocabulary (single source of truth): "Edges" in the vault `README.md` |
| `brain_get_neighbors` | Multi-hop neighbourhood of one note in one call (`service.get_neighbors`): BFS over the same links, `depth` 1–3 (default 2, clamped), `direction` out/in/both at every hop, optional `relations` list. Returns `nodes` (`path, title, type, tags, distance`, no bodies), `edges` (`from_path, resolved_path, target, heading, relation, source, resolved_by, ambiguous`, same names as `brain_get_links`; `resolved_path: null` = unresolved, not walked; one edge per target + heading + source, as in `brain_get_links`) and `truncated` (stopped at the 50-note cap). Scans the index and builds the resolver once per call; shares its start (`_load_link_graph`: direction check, scan, not-found) with `brain_get_links` |
| `brain_create_note` / `brain_update_note` | Single-note write. `properties` **merge**, `null` = empty value, `remove_properties` deletes keys, `body` replaces whole body |
| `brain_patch_note` | Exact-match body edits, each `old` must occur exactly once |
| `brain_append_to_section` | Append under a markdown heading (e.g. a table row) |
| `brain_batch` | Several ops all-or-nothing |
| `brain_delete_note` | Moves to `.trash/` (recoverable) |

Rules when changing brain code:

- **Every write goes through `service.apply_batch`.** It validates all ops in memory first, re-checks that files did not change on disk, writes via temp file + `os.replace`, and rolls back on any failure. Single-note tools are a batch of one.
- **Lossless frontmatter:** never round-trip frontmatter through a parser/dumper. `frontmatter_io.apply_changes` rewrites only the top-level key blocks whose value changed; all other bytes stay as the user wrote them.
- **Optimistic concurrency:** `version` = first 16 hex chars of sha256 of the file bytes. Writes accept `if_version`; mismatch → `version_conflict` with `current_version` and `current_content` in `details`.
- **Paths:** every user path goes through `brain/paths.py` (rejects absolute, `..`, any dot-segment such as `.git`/`.obsidian`/`.trash`/`.index`, and symlink escapes). `.md` is appended when missing.
- **Errors:** raise `BrainError(code, message, details)`. MCP tools return `{"error": {code, message, details}}` with `isError=true`; REST maps codes to HTTP status (`not_found` 404, `already_exists`/`version_conflict` 409, `invalid_path` 400, else 422).
- **Output:** each tool declares an `outputSchema` (`ToolOut` models in `tools/brain.py`, all fields optional so the error shape validates too) and returns `structuredContent` plus the same compact JSON in the text block.
- **Timestamps:** `created_at` = frontmatter `created`/`created_at`, else file time; `updated_at` = frontmatter `updated`/`updated_at`/`modified`, else file mtime; `created_source`/`updated_source` say which. Writes bump `updated`/`updated_at` only if that key already exists.
- **Types are free strings** (known: `note, concept, tool, person, source, hardware, reference, skill, skill-domain, case, context`). The `brain://notes` resource deliberately lists only **Proactive notes** (types `context`/`reference`, see `PROACTIVE_TYPES` in `mcp/resources/brain.py`) as standing background context. The filter is fixed, not configurable; other types are reached via the `brain_*` tools or `brain://notes/{path}`.
- **Types:** frontmatter/error/payload data is typed with `JsonValue`/`JsonMap` (`brain/json_types.py`); `Any` appears only as the commented `JsonPayload` alias in pydantic/MCP-facing models. See `docs/standards/backend/python.md`.
- `.index/search.db` (FTS) lives inside the vault; keep `.index/` in the vault's `.gitignore`.
