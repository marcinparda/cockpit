## Frontend Architecture Standards

### Unidirectional Nx Library Dependency Flow
Enforced by: lint (@nx/enforce-module-boundaries)

Strict dependency direction enforced by ESLint `@nx/enforce-module-boundaries`. Flow: `util → data-access → ui → feature → app`. Lower layers must not import from higher layers.

```
Layer 0 — types/utils   (no internal deps)        → type:util
Layer 1 — data-access   (can import: 0)            → type:data-access
Layer 2 — ui            (can import: 0)            → type:ui
Layer 3 — feature       (can import: 0, 1, 2, 3) → type:feature  (3 = other feature libs)
Layer 4 — apps          (can import: anything)     → type:app
```

| Layer | Nx tag | Libs |
|-------|--------|------|
| types/utils | `type:util` | `@cockpit-app/api-types`, `@cockpit-app/shared-utils` (shared), `@cockpit-app/cv-util` (App util, `libs/<app>/util`) |
| data-access | `type:data-access` | `@cockpit-app/common-shared-data-access`, `@cockpit-app/shared-react-data-access` (shared), `@cockpit-app/cockpit-data-access`, `@cockpit-app/cv-data-access`, `@cockpit-app/habits-data-access`, `@cockpit-app/meeple-data-access`, `@cockpit-app/year-goals-data-access`, `@cockpit-app/store-data-access`, `@cockpit-app/parda-me-data-access` (build-time Node code) and future `@cockpit-app/<app>-data-access` (App data-access, `libs/<app>/data-access`) |
| ui | `type:ui` | `@cockpit-app/shared-react-ui` (Shared UI), `@cockpit-app/cockpit-ui`, `@cockpit-app/cv-ui`, `@cockpit-app/habits-ui`, `@cockpit-app/meeple-ui`, `@cockpit-app/year-goals-ui`, `@cockpit-app/store-ui`, `@cockpit-app/parda-me-ui` and future `@cockpit-app/<app>-ui` (App UI, `libs/<app>/ui`) |
| feature | `type:feature` | `@cockpit-app/shared-react-feature` (shared), `@cockpit-app/cv-feature`, `@cockpit-app/habits-feature`, `@cockpit-app/meeple-feature`, `@cockpit-app/year-goals-feature`, `@cockpit-app/store-feature` and future `@cockpit-app/<app>-feature` (App feature, `libs/<app>/feature`) |
| apps | `type:app` | `apps/*` |

### Nx Library Tags Required
Enforced by: lint (@nx/enforce-module-boundaries) | script (scripts/standards-checks/frontend-workspace)

Every library must have both `type:*` (util/data-access/ui/feature; `type:e2e` for journey-test apps, `type:tooling` for `tools/eslint-rules`) and `scope:*` (shared/cockpit/login/cv/store/habits/meeple/year-goals/parda-me) tags. Source: `eslint.config.mjs` depConstraints.

Libs are also split by scope — **shared** libs (under `libs/shared/`) may be imported by any lib or app at the same or higher layer. **App-specific** libs (e.g. `libs/cockpit/ui/`) may only be imported by their own app.

**Rule:** `data-access` cannot import `ui`. `shared-utils` cannot import `shared-react-data-access`. A shared lib cannot import an app-specific lib.

### UI and Feature Libraries
Enforced by: audit | script (scripts/standards-checks/frontend-workspace)

| Library | Tags | Holds |
|---------|------|-------|
| Shared UI (`shared-react-ui`) | `scope:shared`, `type:ui` | Generic components used by two or more Apps, incl. the `AppShell` every App renders inside (nav items optional: one-page Apps pass none), except Meeple, which draws its own "On the table" frame ([Meeple](../../projects/meeple/README.md#look-on-the-table)) |
| Shared feature (`shared-react-feature`) | `scope:shared`, `type:feature` | Data-connected components used by two or more Apps: `PermissionGuard`, `RequireUser`, `UserMenu` |
| App util (`libs/<app>/util`) | `scope:<app>`, `type:util` | Types and pure helpers that both the App's data-access and UI need (they can't import each other); then the `createXMock` factories live in its test-only `/testing` entry point |
| App data-access (`libs/<app>/data-access`) | `scope:<app>`, `type:data-access` | One App's API layer: zod schemas, endpoints, TanStack Query hooks; `createXMock` factories in a test-only `/testing` entry point when the App has no util lib |
| App UI (`libs/<app>/ui`) | `scope:<app>`, `type:ui` | Presentational components used by one App |
| App feature (`libs/<app>/feature`) | `scope:<app>`, `type:feature` | Data-connected containers: use data-access hooks, compose UI |
| App (`apps/<app>`) | `scope:<app>`, `type:app` | Routing and providers only |

- **Creation:** App util, App data-access, App UI and App feature libs are created only when an App needs them, not up front. `habits` is the reference split: `apps/habits` keeps `main.tsx` (providers) and `app/` (`RequireUser`, router, `AppLayout` + nav items); everything else lives in `libs/habits/{data-access,ui,feature}`. `store` is the same split for a one-page App: `app/app.tsx` holds `RequireUser`, `AppShell` + `UserMenu` (no nav items) and the routes. `cv` adds a util lib: `apps/cv` keeps `main.tsx` and `app/` (auth gate + `AppShell` composition), the rest lives in `libs/cv/{util,data-access,ui,feature}`.
- **Types across the ui boundary:** an App UI component cannot import API types from data-access. It declares the narrow prop shape it reads (e.g. `SortableHabit` in `habits-ui`) and, when it hands the object back through callbacks, is generic over it (`<T extends SortableHabit>`), so feature code passes the full API type unchanged. When the App's own domain model (not an API type) is what both sides edit whole, as `CVData` is for the CV section editors, put it in an App util lib instead of declaring it twice.
- **API map:** every App's `project.json` declares the API code its data-access calls in `metadata.apiPaths` (path prefixes from the repo root): the `cockpit-api/src/services/<service>` packages behind its routes, any other non-shared service they import, and seed scripts its data relies on (e.g. `cockpit-api/scripts/seed_redis_store.py`). Leave out authentication, authorization, users and the rest of the shared list in `scripts/e2e-projects-for-api.sh`; an App that calls nothing else declares `[]`. Update it when the App starts calling another service. A `*-e2e` project declares none: it inherits the map of each App in its `implicitDependencies`. The map decides which journey tests an API change runs ([CI/CD](../../deployment/CICD.md)), and `make gate-test` (`scripts/tests/test_app_api_paths.py`) fails on a missing key, a path that no longer exists, or an e2e project with a map of its own.
- **Tailwind sources:** each App's `styles.css` must `@source` every lib it renders from (`libs/shared/ui/**`, `libs/shared/feature/**`, `libs/<app>/**`), or classes used only in those libs are dropped from the build.
- **Discovery and promotion:** before creating a component, search Shared UI and every App UI lib. A component belongs in Shared UI as soon as two Apps use it: if it exists in another App's lib, move it to Shared UI and reuse it there. Never copy it.
- **ui purity:** a ui component may hold local UI state (open/closed, active tab). It must not import data-access, call the API or hold domain rules. This holds in every scope and is lint-enforced (`type:ui` may depend only on `type:ui` and `type:util`). Why: [ADR 0005](../../adr/0005-ui-libs-are-pure-in-every-scope.md).

### Apps Are Thin Composition Entry Points
Enforced by: audit

Apps only wire providers, routing, and top-level composition. Business logic lives in libs, not in app-level code. Apps compose building blocks from libs rather than implementing logic directly — `apps/store` is the canonical example: frame → `AppShell` (`@cockpit-app/shared-react-ui`), login check and user area → `RequireUser` / `UserMenu` (`@cockpit-app/shared-react-feature`), the page → `@cockpit-app/store-feature`.

All `@cockpit-app/*` path aliases are declared in `tsconfig.base.json` (see [typescript.md](typescript.md)).

### Code Splitting Keeps Every App Chunk Under 500 kB
Enforced by: script (scripts/standards-checks/frontend-workspace), lint (@nx/workspace-lazy-route-pages, @nx/workspace-lazy-heavy-libraries)

No app build may print Vite's "chunks larger than 500 kB" warning, and `chunkSizeWarningLimit` is never raised for an app (only for the Storybook build, in `viteFinal`).

- **Route pages are lazy.** A module named `<Name>Page` is never a static import or re-export (`@nx/workspace-lazy-route-pages`; parda.me is exempt, React Router splits its route files itself). Export them from the feature lib's barrel as `lazy(() => import('./Page'))` (`habits-feature`'s `lazyPages.ts`), and render the routes inside a `Suspense` with `LoadingFallback` (`@cockpit-app/shared-react-ui`).
- **Heavy components are lazy.** A component that pulls in a big library only some screens use (recharts, Monaco, print/markdown) gets a `Lazy<Name>` wrapper next to it in the ui lib: `lazy` + `Suspense` + `LoadingFallback`. Consumers import the wrapper, never the heavy component. `@nx/workspace-lazy-heavy-libraries` flags a static import of recharts, Monaco, `react-to-print`, `react-markdown` or `html2pdf.js` in a file with no `Lazy<Name>` sibling, and a static import of a component that has one from anywhere but the wrapper.
- **Use relative dynamic imports inside the lib.** A dynamic `import('@cockpit-app/<x>-feature')` of a lib's alias is forbidden when anything else imports that lib statically (`@nx/enforce-module-boundaries`), and it pulls the whole barrel into one chunk anyway.
- **Vendor split.** Each app's `vite.config.mts` sets `build.rollupOptions.output.manualChunks` to `manualChunks` from `cockpit-app/vite.manual-chunks.mts`, so React, Radix, zod and TanStack Query load as separate chunks. The Faro SDK (`vendor-faro`) is loaded on demand by `startErrorReporting`, never statically. Add a package there only when a build still warns.
- **Tests** of a lazy component await it (`findBy*`), they don't `getBy*` it.

### OpenAPI-Generated TypeScript Types
Enforced by: review

All apps use `@cockpit-app/api-types` (`libs/shared/types/api-types`, auto-generated OpenAPI types + Zod schemas). Refresh with `make app-update-types`. Never manually write types that duplicate API response shapes.

### Nx Tooling
Enforced by: review

Run tasks via `nx`, not underlying tooling directly, and use the Nx MCP tools. See the "General Guidelines for working with Nx" section in [`cockpit-app/AGENTS.md`](../../../cockpit-app/AGENTS.md) (auto-maintained by Nx — canonical copy lives there, don't duplicate).

### Custom ESLint Rules
Enforced by: review

Rules no published plugin covers live in the workspace ESLint plugin in `cockpit-app/tools/eslint-rules` (its own Nx project, `type:tooling`). Add one with `npx nx g @nx/eslint:workspace-rule --name=<rule>`, drop the generated `*.spec.ts` (the checks get no `RuleTester` suites: running them on the real code is their test) and switch it on as `'@nx/workspace-<rule>': 'error'` in the root `eslint.config.mjs`. `@nx/eslint-plugin` loads the TypeScript rules itself, and every project's inferred `lint` target lists `tools/eslint-rules/**/*` as an input, so a rule change marks every project affected and lints them all. Today's rules: `no-raw-fetch`, `no-inline-api-paths` and `query-keys-from-registry` ([components.md](components.md)); `lazy-route-pages` and `lazy-heavy-libraries` (Code Splitting, above); `props-type-name` and `class-name-bans` ([components.md](components.md)).

### Cookie-Based Auth with `credentials: 'include'`
Enforced by: lint (no-restricted-imports for bare `logout`; @nx/workspace-no-raw-fetch)

Cookie-based sessions with refresh token, all apps are React now (no Angular exceptions):

1. **Login**: `POST /api/v1/authentication/sessions/login` → API sets HttpOnly cookies (session + refresh token)
2. **Requests**: every API call goes through `fetcher`, which sets `credentials: 'include'`, so cookies are sent automatically
3. **401**: `fetcher` catches 401 → `POST /api/v1/authentication/tokens/refresh` → retry original request. If refresh also fails and `withRedirect=true` → `logoutAndRedirect()`
4. **Logout**: always call `logoutAndRedirect()` (`common-shared-data-access`): it ends the session, then redirects to `loginUrl?redirect_uri=<current>` even if the API call fails. Login then honours `redirect_uri` (allowed: `https://parda.me` or `*.parda.me`; `http://localhost:<port>` in development) and falls back to the Dashboard (`cockpitUrl`) when it is missing or rejected. Bare `logout()` only ends the session and leaves the user on a dead page.

## App Inventory (reference)

```
cockpit-app/
├── apps/
│   ├── cockpit/     # React 19 — Dashboard: Tiles to every App and service (port 4203)
│   ├── login/       # React 19 — auth gate (port 4202)
│   ├── cv/          # React 19 — CV editor (port 4204)
│   ├── store/       # React 19 — key-value store browser (port 4205)
│   ├── habits/      # React 19 — habit tracker (port 4208, habits.parda.me)
│   ├── meeple/      # React 19 — helpers for board game nights, installable and offline (port 4209, meeple.parda.me)
│   ├── year-goals/  # React 19 — goals of the year and their months (port 4210, year-goals.parda.me)
│   └── parda-me/    # React Router 7, prerendered — public App parda.me (port 4200)
└── libs/
    ├── cockpit/data-access/           # Dashboard Tiles query + favorite mutation (+ /testing mock factories)
    ├── cockpit/ui/                    # Dashboard App UI: Tile, TileSkeleton (scope:cockpit, type:ui)
    ├── cv/util/                       # CV types, slug helpers (+ /testing mock factories)
    ├── cv/data-access/                # CV store calls, useCVData, usePresets
    ├── cv/ui/                         # CV App UI (presentational, pure)
    ├── cv/feature/                    # CVEditor
    ├── habits/data-access/            # Habits API hooks, schemas, endpoints (+ /testing mock factories)
    ├── year-goals/data-access/        # Year Goals API hooks, schemas, endpoints (+ /testing mock factories)
    ├── habits/ui/                     # Habits App UI (presentational, pure)
    ├── habits/feature/                # Habits pages and data-connected sheets
    ├── meeple/data-access/            # Meeple Narrator API, hooks, schemas, endpoints (+ /testing mock factories)
    ├── meeple/ui/                     # Meeple App UI (table parts, helper table, settings view, timer, dice, spy and narrator views; pure)
    ├── meeple/feature/                # Meeple session gate, home page, settings page, helper registry, helper pages
    ├── year-goals/ui/                 # Year Goals App UI (empty state; pure)
    ├── year-goals/feature/            # Year Goals access gate (Permission check) and the Year, Month and Plan pages
    ├── store/data-access/             # Store API, hooks, schemas, endpoints (+ /testing mock factories)
    ├── store/ui/                      # Store App UI (MonacoEditor; pure)
    ├── store/feature/                 # Store browser page, key tree, entry panel
    ├── parda-me/data-access/          # Build-time content loading, Markdown, RSS, prerender paths (+ /testing mock factories)
    ├── parda-me/ui/                   # parda.me pages and layout (pure)
    ├── <app>/{util,data-access,ui,feature} # App libs, created only when the App needs them
    ├── shared/types/api-types/        # Auto-generated OpenAPI types + Zod schemas
    ├── shared/data-access/common/     # Framework-agnostic API layer (fetch, auth)
    ├── shared/data-access/react/      # React-specific hooks (useUser, QueryClient)
    ├── shared/ui/react/               # Primitive React components (Radix UI / shadcn-style)
    ├── shared/feature/react/          # Shared feature libs (scope:shared, type:feature)
    ├── shared/e2e-login/              # Test-only: the journey tests' shared login steps (scope:shared, type:util)
    └── shared/utils/                  # environments, cn(), logger, error reporting, predicates
```

Note: `store` was migrated from Angular 19 to React 19 (see GitHub issue #81) — all apps are React 19.

### State Management by App
Enforced by: review

| App     | Pattern                                                                        |
| ------- | ------------------------------------------------------------------------------ |
| cockpit | TanStack Query for server state only                                           |
| login   | `useState` — minimal local state                                               |
| cv      | TanStack Query for server state                                                |
| store   | TanStack Query + `useReducer` for tree state                                   |
| habits  | TanStack Query, service worker registered for push notifications               |
| meeple  | `localStorage` for settings, a service worker caching the build for offline use, the Narrator's saved games in the Cache API |
| year-goals | TanStack Query; `YearGoalsGate` checks the `year_goals` read Permission and shows a no-access message without it |
| parda-me | None: route loaders run at build time (prerender), pages are static             |

### Deployment
Enforced by: review

Each app has `apps/{name}/Dockerfile`:

- Base: pinned `nginx` Alpine (tag in [`containers.md`](../global/containers.md))
- Copy `dist/apps/{name}` → `/usr/share/nginx/html`
- Nginx config: `try_files $uri $uri/ /index.html` (SPA fallback). Exception: `parda-me` is prerendered and serves its files with a real 404 ([ADR 0010](../../adr/0010-parda-me-prerendered-react-router.md), `apps/parda-me/nginx/parda-me.conf`)
- Target platform: `linux/arm64` (Raspberry Pi)

Images pushed to `ghcr.io/{owner}/cockpit-{appname}:{sha}` and `:latest`. CI uses `nx affected` — only changed apps rebuild on each push to `master`.

### Adding a New Component to `@cockpit-app/shared-react-ui`
Enforced by: review

See [`libs/shared/ui/react/README.md`](../../../cockpit-app/libs/shared/ui/react/README.md).
