# System Architecture

## Overview
Cockpit is a fullstack monorepo: a Python/FastAPI backend and an Nx-managed React frontend, both deployed as separate Docker containers on a Raspberry Pi. The backend exposes a REST API and MCP server; the frontend consists of independent apps each serving a distinct purpose.

## Architecture Pattern
**Pattern**: Modular fullstack monorepo with layered backend services and scope-isolated frontend apps

The backend follows a strict 3-layer pattern per service. The frontend enforces unidirectional dependency flow across library types via Nx module boundaries.

## System Structure

### Backend — `cockpit-api/`
- **Location**: `cockpit-api/src/`
- **Purpose**: FastAPI REST API, MCP server, integrations with external services
- **Layer Pattern** (per service):
  ```
  router.py  →  service.py  →  repository.py
  (HTTP)        (business)      (DB queries)
  ```
- **Services**: `actual`, `authentication`, `authorization`, `brain`, `dashboard`, `habits`, `health`, `mcp`, `meeple`, `oauth`, `redis_store`, `users`, `vikunja`, `year_goals`
- **Core Modules**: `core/config.py`, `core/database.py`, `core/scheduler.py`, `core/logging.py`, `core/metrics.py`, `core/tracing.py`
- **Common**: `common/models.py` (shared SQLAlchemy base mixins), `common/client_ip.py`, `common/login_throttle.py`, `common/mailer.py`, `common/redaction.py`, `common/middleware/` (`jwt_validation.py`, `rate_limit.py`, `request_context.py`)
- **Key Files**: `src/main.py` (app entry), `alembic/` (migrations), `pyproject.toml`

### Frontend — `cockpit-app/`
- **Location**: `cockpit-app/apps/` and `cockpit-app/libs/`
- **Purpose**: Nx monorepo with 8 independent web apps sharing common libraries
- **Apps**:
  - `apps/cockpit/` — React 19: the Dashboard: the main entry point, showing Tiles that link to Apps and external services
  - `apps/login/` — React 19: authentication flow
  - `apps/cv/` — React 19: CV/portfolio site
  - `apps/store/` — React 19: key-value store browser (same pattern as cockpit — Vite + TanStack Query + shadcn/ui + Tailwind CSS v4)
  - `apps/habits/` — React 19: habit tracker (same pattern as cockpit, service worker for push notifications)
  - `apps/meeple/` — React 19: helpers for board game nights on one phone, no shared `AppShell` ([meeple](../meeple/README.md))
  - `apps/year-goals/` — React 19: goals of a year and their months ([year-goals](../year-goals/README.md))
  - `apps/parda-me/` — React Router 7, prerendered: the public App at `parda.me` (blog, newsletters, RSS); no API, no login ([ADR 0010](../../adr/0010-parda-me-prerendered-react-router.md))
- **Lib Layer Hierarchy** (strict, enforced by ESLint):
  ```
  util  →  data-access  →  feature
  util  →  ui  →  feature   (ui never imports data-access, see ADR 0005)
  ```
- **Shared Libraries** (`libs/shared/`):
  - `types/` — `@cockpit-app/api-types`: OpenAPI-generated TypeScript types
  - `data-access/` — React Query hooks, API service clients
  - `ui/react/` — Shared React component library (`@cockpit-app/shared-react-ui`): shadcn/ui-style primitives (Select, AlertDialog, Toaster, etc.) using Radix UI + CVA + Tailwind
  - `feature/` — Shared feature modules
  - `utils/` — Pure utility functions
- **App-specific** (`libs/<app>/util`, `libs/<app>/data-access`, `libs/<app>/ui`, `libs/<app>/feature`): created only when an App needs them; e.g. `libs/cockpit/ui` holds the Dashboard's `Tile` and `TileSkeleton` and `libs/cockpit/data-access` its Tiles query and favorite mutation, `libs/habits/` and `libs/store/` each hold data-access, ui and feature for their App, `libs/cv/` holds all four for the CV editor, and `libs/parda-me/` holds data-access (build-time) and ui for parda.me
- **App shell**: the Dashboard, Habits, Store and CV editor render inside the shared `AppShell` (Shared UI) with `RequireUser` and `UserMenu` (Shared feature); the Dashboard, Store and CV editor pass no nav items
- **Dashboard Tiles**: the API owns the Tile catalog (`dashboard` service, see [`docs/backend/ARCHITECTURE.md`](../../backend/ARCHITECTURE.md#dashboard-tiles)); the Dashboard renders `GET /api/v1/dashboard/tiles` as-is in one grid (Favorite tiles first, then catalog order), shows six `TileSkeleton` placeholders (grid `aria-busy`) and a "Loading your apps…" subtitle on the first load, and shows an error with Retry if it fails (background refetches keep the cached grid). `TilesPage` owns the "Apps" heading and subtitle. The star on each `Tile` toggles a favorite optimistically (`useSetTileFavorite` re-sorts the cached list by `is_favorite`, then `sort_order`); a failed save rolls back and shows an error toast. The API's `icon` name maps to a lucide icon in `apps/cockpit/src/app/tiles/tileIcon.ts`, with a generic fallback for unknown names

### Deployment — `deployment-scripts/`
- **Location**: `deployment-scripts/`, `.github/workflows/`
- **Purpose**: CI/CD pipelines and SSH deployment scripts to Raspberry Pi
- **Key Files**: `*-deploy.yml` (build + push), `*-deploy-to-production.yml` (SSH pull + restart)

## Data Flow

```
Browser App
    │
    ▼
cockpit-app (React)
    │  HTTP REST (JWT)
    ▼
cockpit-api (FastAPI)
    ├── PostgreSQL (Cockpit's own data: users, roles and permissions, habits, tile favorites, OAuth data)
    ├── Redis (Redis store, sessions, cache, rate limits)
    ├── Vault (Notes: plain Markdown files, see ADR 0003)
    ├── External APIs:
    │   ├── Vikunja (Tasks, see ADR 0004)
    │   └── Actual Budget (Budget, over HTTP via `actual-http-api`, see ADR 0004)
    └── Langfuse Cloud (MCP server: one trace per MCP tool call)

Claude Code (local sessions and pickup runs)
    │  Stop hook sends each turn's transcript
    ▼
Langfuse Cloud (observability)
```

**Type Safety Bridge**: API → OpenAPI spec → `make app-update-types` → `@cockpit-app/api-types` → all frontend apps

## External Integrations
| Service | Protocol | Purpose |
|---------|----------|---------|
| Vikunja | REST API | Tasks ([ADR 0004](../../adr/0004-tasks-and-finance-stay-in-external-services.md)) |
| Actual Budget | HTTP (via `actual-http-api`) | Budget ([ADR 0004](../../adr/0004-tasks-and-finance-stay-in-external-services.md); [Actual README](../actual/README.md)) |
| Langfuse Cloud | REST API | Claude Code tracing via a Stop hook ([setup](../langfuse/README.md)); one trace per MCP tool call from the API's MCP server ([telemetry](../../backend/MCP_SERVER.md#tool-call-telemetry)) |
| Redis | TCP | Redis store, caching, sessions, rate limiting |
| MCP Server | stdio/HTTP | MCP tools that external Agents call |

## Database Schema
- Managed via Alembic migrations in `cockpit-api/alembic/`
- Models defined with SQLAlchemy in `cockpit-api/src/services/*/` (co-located with service); they are separate from the Pydantic schemas
- All DB columns use `Mapped[]` type annotations (enforced convention)

## Configuration
- Backend: `.env` file loaded via `pydantic-settings` in `core/config.py`
- Frontend: Vite env vars (`VITE_*`) per app
- Secrets: GitHub Actions secrets for CI/CD (documented in `docs/deployment/GITHUB_SECRETS.md`)
- Docker: Environment variables injected at container runtime

## Deployment Architecture

```
GitHub Actions
    │
    ├── PR: lint + typecheck + test
    ├── Merge to main: build Docker image → push to ghcr.io
    ├── Manual trigger: SSH to Raspberry Pi → docker pull + restart
    └── Weekly cron: SSH to Pi → backup all DBs + data to ~/backups/
```

- Each app is an independent Docker container
- Production containers run via plain `docker run` from the deployment scripts; Docker Compose files are for local dev and tests ([production stack](../../deployment/PRODUCTION_STACK.md))
- Data persisted via Docker volumes (PostgreSQL data, Actual Budget files)
- Reverse proxy (Nginx or Traefik) assumed at Raspberry Pi for routing
