# year-goals

React 19 App for the goals of a year and their months. Part of the `cockpit-app` Nx monorepo (`apps/year-goals/`). Spec: parent issue #449, first ticket #451. So far it is the App's shell only: access, the Tile and three empty pages. Goals, months and the API module come in later tickets.

- **Port**: 4210 (prod container `year-goals`, image `ghcr.io/marcinparda/cockpit-year-goals:latest`, `year-goals.parda.me`)
- **Access**: the Permission `year_goals:read`. The Feature `year_goals` (create, read, update, delete) and the Dashboard Tile (key `year-goals`, icon `target`, needs `year_goals:read`) come from migration `7c2e5a9d1f84`, which also gives every User who holds a Habits Permission the same action of Year Goals. The Tile's URL comes from `TILE_URLS`. The migration also merges the two heads Alembic had on `0a1044a7269d`.
- **Session and access**: `RequireUser` sends a User without a Session to Login (and back). `YearGoalsGate` then checks `year_goals:read` and, without it, shows "You have no access to Year Goals" instead of the App (it doesn't log the User out, unlike `PermissionGuard`).
- **Layout**: `App` wraps `RequireUser` and `YearGoalsGate` around a `BrowserRouter`, the router and `AppLayout` (shared `AppShell` with Year, Month and Plan the year in its nav). Code split like [habits](../habits/README.md): `libs/year-goals/ui` (`EmptyState`, pure) and `libs/year-goals/feature` (`YearGoalsGate`, `YearPage` at `/`, `MonthPage` at `/month`, `PlanPage` at `/plan`). No data-access lib yet: the App calls no API of its own (`apiPaths: []`).
- **Journey tests**: `apps/year-goals-e2e` (`open.e2e.spec.ts`: from the Tile to the empty Year page; `logged-out.e2e.spec.ts`: a visitor without a Session is sent to Login).

## First deployment

What the maintainer sets before the first deploy (the API fails listing Tiles when the Tile's URL is missing):

1. `TILE_URLS` must hold `"year-goals":"https://year-goals.parda.me"`. It is in `deployment-scripts/deploy-api.sh`, so it ships with the deploy.
2. `CORS_ORIGINS` (GitHub secret) must include `https://year-goals.parda.me`.
3. A Cloudflare Tunnel public hostname `year-goals.parda.me` → `http://localhost:4210`, and a DNS record for it (see [production stack](../../deployment/PRODUCTION_STACK.md)).
