# habits-data-access

Habits API layer: zod schemas, endpoints, TanStack Query hooks and the Web Push key fetch. Test fixtures `createHabitMock` / `createCategoryMock` live in a separate entry point, `@cockpit-app/habits-data-access/testing`, so they stay out of the production barrel.

Tags: `scope:habits`, `type:data-access`. Imported by `habits-feature` (never by `habits-ui`).

## Running unit tests

Run `nx test habits-data-access`.
