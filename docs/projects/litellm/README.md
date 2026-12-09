# litellm

Unified LLM gateway. External service, not part of the `cockpit-app` monorepo.

- **Port**: 4000 (prod container `litellm`), public at `litellm.parda.me`
- **Role**: single proxy all AI traffic routes through — Claude Code/Kiro use OAuth passthrough to Anthropic (`forward_client_headers_to_llm_api: true` + `x-litellm-api-key` header)
- **Observability**: logs to Langfuse Cloud through the `langfuse_otel` callback (OTEL endpoint). The older `langfuse` callback stopped working when Langfuse Cloud shut down its legacy ingestion API on 2026-11-16.
- **No admin UI**: the proxy runs without a database, and the LiteLLM UI login needs one (`Not connected to DB!`). Use Langfuse to see traffic, models and cost.
- **Claude desktop app is not proxied**: the desktop app sets `ANTHROPIC_BASE_URL=https://api.anthropic.com` for its own sessions, so they skip LiteLLM and never reach Langfuse. Only `claude` run from a terminal with the env vars in [`SETUP.md`](SETUP.md) goes through it.
- **Secrets**: `LITELLM_MASTER_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_HOST`, `OPEN_ROUTER_KEY` (GitHub Secrets)

Full setup detail (architecture diagram, auth mechanism, Langfuse setup, local dev env vars, Cloudflare Tunnel config): [`SETUP.md`](SETUP.md).
