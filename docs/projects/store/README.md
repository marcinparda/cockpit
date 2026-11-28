# store

React 19 key-value store browser. Part of the `cockpit-app` Nx monorepo (`apps/store/`).

- **Port**: 4205 (prod container `store`, image `ghcr.io/marcinparda/cockpit-store:latest`)
- **State**: TanStack Query + `useReducer` for tree state
- **History**: migrated from Angular 19 to React 19 — see GitHub issue #81
- **Deployment**: independent Docker container (`nginx:alpine`, SPA fallback), `linux/arm64`
- **Layout**: `app/app.tsx` wraps everything in `RequireUser` (no session → redirect to Login) and renders the shared **App shell** (`AppShell`, `appName="Store"`, `UserMenu` in its user area, no nav items). `StoreBrowserPage` sits inside `PermissionGuard` (`redis_store:read`). From `md:` up the key tree (`w-72`) and the entry panel sit side by side; below `md:` the panel replaces the tree while it is open, and Close brings the tree back.
- **Libs**:
  - `libs/store/data-access` (`@cockpit-app/store-data-access`): API calls, endpoints, zod schemas, TanStack Query hooks. Mock factories via `@cockpit-app/store-data-access/testing`.
  - `libs/store/ui` (`@cockpit-app/store-ui`): `MonacoEditor` (pure).
  - `libs/store/feature` (`@cockpit-app/store-feature`): `StoreBrowserPage`, `KeyList`, `EntryPanel`.

Same pattern as `cockpit` (Vite + TanStack Query + shadcn/ui + Tailwind CSS v4). See [`../cockpit/architecture.md`](../cockpit/architecture.md) for the full monorepo layout.
