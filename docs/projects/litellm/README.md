# litellm

Unified LLM gateway. External service, not part of the `cockpit-app` monorepo.

- **Port**: 4000 (prod container `litellm`), public at `litellm.parda.me`
- **Role**: proxy for server-side AI traffic and opt-in local clients (Kiro), which use OAuth passthrough to Anthropic (`forward_client_headers_to_llm_api: true` + `x-litellm-api-key` header)
- **Observability**: logs to Langfuse Cloud through the `langfuse_otel` callback (OTEL endpoint). The older `langfuse` callback stopped working when Langfuse Cloud shut down its legacy ingestion API on 2026-11-16.
- **No admin UI**: the proxy runs without a database, and the LiteLLM UI login needs one (`Not connected to DB!`). Use Langfuse to see traffic, models and cost.
- **Claude Code is not proxied**: the desktop app sets `ANTHROPIC_BASE_URL=https://api.anthropic.com` for its own sessions, and a `settings.json` `env` value can't override it. So all Claude Code sessions, terminal included, reach Langfuse through a Stop hook instead of LiteLLM, which avoids logging terminal turns twice ([`SETUP.md`](SETUP.md#claude-code-langfuse-stop-hook)).
- **Secrets**: `LITELLM_MASTER_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST`, `OPEN_ROUTER_KEY` (GitHub Secrets)

Full setup detail (architecture diagram, auth mechanism, Langfuse setup, local dev env vars, Cloudflare Tunnel config): [`SETUP.md`](SETUP.md).
