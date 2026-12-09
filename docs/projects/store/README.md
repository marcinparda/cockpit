# store

React 19 key-value store browser. Part of the `cockpit-app` Nx monorepo (`apps/store/`).

- **Port**: 4205 (prod container `store`, image `ghcr.io/marcinparda/cockpit-store:latest`)
- **State**: TanStack Query + `useReducer` for tree state
- **History**: migrated from Angular 19 to React 19 — see GitHub issue #81
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`
- **Layout**: `app/app.tsx` wraps everything in `RequireUser` (no session → redirect to Login) and renders the shared **App shell** (`AppShell`, `appName="Store"`, `UserMenu` in its user area, no nav items). `StoreBrowserPage` sits inside `PermissionGuard` (`redis_store:read`). From `md:` up the key tree (`w-72`) and the entry panel sit side by side; below `md:` the panel replaces the tree while it is open, and Close brings the tree back.
- **Libs**:
  - `libs/store/data-access` (`@cockpit-app/store-data-access`): endpoints, zod schemas, TanStack Query hooks (`storeQueries` option factories; `useStoreTreeFetchers` for the key tree's on-expand loads; save and delete update the entry cache), and `parseStoreKey` for `prefix:category:key` strings. The raw API calls stay internal, so server state only goes through TanStack Query. Mock factories via `@cockpit-app/store-data-access/testing`.
  - `libs/store/ui` (`@cockpit-app/store-ui`): `MonacoEditor` (pure).
  - `libs/store/feature` (`@cockpit-app/store-feature`): `StoreBrowserPage`, `KeyList`, `EntryPanel`. Every control uses `TAP_TARGET` / `TAP_TARGET_ICON` from `tapTarget.ts` (44px on phones, `h-9` from `md:` up).

- **Errors**: invalid JSON on create or save shows "Invalid JSON" and sends nothing. A failed delete shows a generic message, never the API's error detail, and the entry stays listed. Save and create API failures show the API's raw error message.
- **Journey tests**: `apps/store-e2e` (Playwright), one spec per journey; each test seeds its own entries under a unique `e2e-<journey>-…` prefix (`src/store.ts`).
  - Browse: log in through Login, drill down prefix → category → key, see the JSON; logged out, Store sends you to Login.
  - Create: a new entry appears in the list; invalid JSON shows an error and nothing is created.
  - Edit: the change persists after a reload; invalid JSON shows an error and the entry is unchanged.
  - Delete: the entry is gone from the list; Mocked E2E (`delete.mocked-e2e.spec.ts`): the DELETE returns 500, a generic error shows, the entry stays.
  - Run: [Running Journey Tests](../../standards/testing/test-writing.md#running-journey-tests).

Same pattern as `cockpit` (Vite + TanStack Query + shadcn/ui + Tailwind CSS v4). See [`../cockpit/architecture.md`](../cockpit/architecture.md) for the full monorepo layout.
