# docs/backend/

`cockpit-api`-specific reference docs. This is a pointer index only — content lives in each linked file.

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — overall architecture, DB design, permissions, import conventions
- [`COOKIE_AUTH.md`](COOKIE_AUTH.md) — HTTP-only cookie auth alongside Bearer tokens
- [`DEVELOPMENT_COMMANDS.md`](DEVELOPMENT_COMMANDS.md) — commands to run/develop the app
- [`EVALS.md`](EVALS.md) — MCP tool-selection Eval (promptfoo): `make eval`, reading results, eval best practices, how to add a case
- [`MAGIC_LINKS.md`](MAGIC_LINKS.md) — magic link sign-in: endpoints, limits, mailer, SMTP settings
- [`MCP_SERVER.md`](MCP_SERVER.md) — MCP server: adding tools/resources
- [`PRODUCTION_STACK.md`](PRODUCTION_STACK.md) — prod containers/networking on Raspberry Pi
- [`RATE_LIMITING.md`](RATE_LIMITING.md) — rate limit rules, login failure backoff, client IP detection
- [`UPSTREAM_APIS.md`](UPSTREAM_APIS.md) — upstream API specs this service proxies (`actual-budget.openapi.json`, `vikunja.openapi.json`)
