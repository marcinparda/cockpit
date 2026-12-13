# cockpit (Dashboard)

React 19 Dashboard, the entry point to the other Apps. Part of the `cockpit-app` Nx monorepo (`apps/cockpit/`).

- **Port**: 4203
- **Layout**: `RequireUser` (no Session → redirect to Login) around the shared App shell; `TilesPage` renders `GET /api/v1/dashboard/tiles` as one grid, Favorite tiles first. A failed first load shows an error with Retry; a favorite toggle is optimistic and rolls back with an error toast when the save fails.
- **Journey tests**: `apps/cockpit-e2e` (Playwright), logged in through Login as the seeded admin against the API stack. One spec per tier per journey:
  - Open the Dashboard: log in through Login, see the Tile grid, each Tile links to its App; logged out, the Dashboard sends you to Login. Mocked E2E (`open.mocked-e2e.spec.ts`): the Tiles request returns 500, an error with Retry shows, and Retry loads the grid.
  - Favorite a Tile: star a Tile, it moves to the front and stays there after a reload. Mocked E2E (`favorite.mocked-e2e.spec.ts`): the favorite save returns 500, the star rolls back and an error toast shows.
  - Run: `npx nx e2e cockpit-e2e` after `make e2e-stack`; see [Running Journey Tests](../../standards/testing/test-writing.md#running-journey-tests).

Wider context: [`architecture.md`](architecture.md), [`vision.md`](vision.md), [`tech-stack.md`](tech-stack.md).
