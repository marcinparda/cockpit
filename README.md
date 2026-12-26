# Cockpit

Personal agent platform — self-hosted on Raspberry Pi (arm64).

| Project                        | Stack                                           | What                                                                   |
| ------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------- |
| [`cockpit-api/`](cockpit-api/) | Python · FastAPI · PostgreSQL · Redis           | REST API + MCP server. Integrates Vikunja, Actual Budget, brain notes. |
| [`cockpit-app/`](cockpit-app/) | Nx · React 19 · Tailwind · shadcn/ui | Multi-app frontend monorepo (login, cockpit, cv, store, habits, meeple, year-goals, parda-me). Storybook for UI docs. |
| [`reservations-demo/`](reservations-demo/) | FastAPI · React · Postgres · Docker Compose | Local microservice showcase (ticket reservations). One command: `make demo-up`. Not deployed. |

## Architecture at a Glance

**API** — Modular monolith, layered per service: `router → service → repository`. Async SQLAlchemy, Alembic migrations, RBAC permissions.
→ [`docs/backend/ARCHITECTURE.md`](docs/backend/ARCHITECTURE.md)

**App** — Nx enforce-module-boundaries with strict layer direction: `types → data-access → ui → feature → app`. Cookie-based auth, TanStack Query.
→ [`docs/standards/frontend/architecture.md`](docs/standards/frontend/architecture.md)

**Deployment** — Docker containers on Raspberry Pi, no docker-compose in prod. Pinned `nginx` Alpine for apps, CI via `nx affected`.
→ [`AGENTS.md`](AGENTS.md) (prod stack & ports)

## Where to Look

| Topic                                 | File                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| Production containers & ports         | [`AGENTS.md`](AGENTS.md)                                                               |
| API architecture & DB patterns        | [`docs/backend/ARCHITECTURE.md`](docs/backend/ARCHITECTURE.md)                 |
| API dev commands (run, migrate, test) | [`docs/backend/DEVELOPMENT_COMMANDS.md`](docs/backend/DEVELOPMENT_COMMANDS.md) |
| MCP tools & resources                 | [`docs/backend/MCP_SERVER.md`](docs/backend/MCP_SERVER.md)                     |
| Upstream API specs (Vikunja, Actual)  | [`docs/backend/UPSTREAM_APIS.md`](docs/backend/UPSTREAM_APIS.md)               |
| Claude Code tracing (Langfuse)        | [`docs/projects/langfuse/README.md`](docs/projects/langfuse/README.md)                 |
| App architecture & lib layout         | [`docs/standards/frontend/architecture.md`](docs/standards/frontend/architecture.md) |
| CI/CD pipelines                       | [`.github/`](.github/)                                                                 |
| GitHub Secrets reference              | [`AGENTS.md`](AGENTS.md)                                                               |

## Development

Root Makefile orchestrates both projects:

```bash
make install          # install deps for API + App, enable the pre-push hook
make run              # start API (docker, detached) + all frontend apps
make test             # run all tests
make check            # the quality gate: format, lint, typecheck, test for changed projects
```

Full API dev commands: [`docs/backend/DEVELOPMENT_COMMANDS.md`](docs/backend/DEVELOPMENT_COMMANDS.md)

## Enforced Practices

- **Deployment**: Every merge to `master` auto-deploys affected projects via path-triggered GitHub Actions. No manual deploys.
- **Backup**: Database volumes (`~/vikunja/db`, PostgreSQL) must have scheduled backups on the Pi. Verify restore periodically.
- **Testing**: coverage thresholds (80% for the API, per app for the frontend) are enforced by `make check` on push and in CI. Write tests for new code.
- **Type safety**: API types auto-generated from OpenAPI spec → shared across all apps. No manual type duplication.
- **Boundaries**: Nx module boundary rules enforced at lint time. No cross-layer imports.
- **Quality gate**: format, lint, typecheck and tests run per edit, on push and in CI ([`docs/standards/global/quality-gate.md`](docs/standards/global/quality-gate.md)).
- **Permissions**: All business endpoints require `require_permission` dependency. No unprotected routes.

## Disclaimer

This is a **personal project** built for my specific use cases. You're welcome to fork it and get inspired, but be aware:

- The setup is tightly coupled to a Raspberry Pi deployment behind Cloudflare Tunnel — replicating it is time-consuming.
- It's not a general-purpose framework or template.
- I don't accept unsolicited PRs. If you'd like to contribute an improvement, contact me first so we can agree on scope before any code is written.
