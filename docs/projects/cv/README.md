# cv

React 19 CV/portfolio site. Part of the `cockpit-app` Nx monorepo (`apps/cv/`).

- **Port**: 4204 (prod container `cv`, image `ghcr.io/marcinparda/cockpit-cv:latest`)
- **Framework**: React 19, TanStack Query for server state
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`, rebuilt on `nx affected` when changed
- **Layout**: `App` loads the user with `useUser` (no `RequireUser`, since an anonymous visitor must not land on Login). Logged in: the editor renders inside the shared **App shell** (`AppShell` with App name "CV", `UserMenu` in the user area, no nav items, `fillViewport` so the editor and preview panels scroll on their own). Below `md` (768px) the editor shows Edit and Preview tabs instead of the panels (`EditorLayout` in `cv-ui`), with 44px tap targets; the CV document reflows to one column below `sm` without changing print/PDF output. The CV document (preview wrapper, `CVSkeleton`) is a paper page and always renders light: the `cv-light` class in `apps/cv/src/styles.css` re-declares the light theme tokens on that subtree, so the App's `.dark` theme does not reach it, while the rest of the editor follows the theme. Anonymous: redirect to the public CV `https://parda.me/cv.pdf`, no shell.
- **Code layout**: the App folder holds only providers (`main.tsx`) and composition (`app/`). `CVEditor` lives in `cv-feature`, presentational panels, dialogs, CV sections and section editors in `cv-ui` (pure), hooks and store calls in `cv-data-access`, and the types and slug helpers both of those need in `cv-util` (mock factories in its test-only `/testing` entry point). Buttons, inputs, labels, textareas, section tabs (`TabBar`) and dialogs (`AlertDialog`) come from `shared-react-ui`.

All apps in the monorepo (`cockpit`, `login`, `cv`, `store`, `habits`, `parda-me`) are React 19. See [`../cockpit/architecture.md`](../cockpit/architecture.md) for the full monorepo layout and [`docs/standards/frontend/architecture.md`](../../standards/frontend/architecture.md) for cross-app conventions.
