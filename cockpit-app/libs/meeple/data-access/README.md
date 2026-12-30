# meeple-data-access

Meeple's API layer, for the Narrator only: zod schemas (checked against the generated `@cockpit-app/api-types`), endpoints, TanStack Query hooks for the games and their recordings, the audio fetch and `apiErrorMessage` (the API's `detail` out of a failed call).

The test-only entry point `@cockpit-app/meeple-data-access/testing` (`src/testing.ts`) exports the `createNarratorGameMock` / `createNarratorRecordingMock` factories for specs.

Tags: `scope:meeple`, `type:data-access`. Imported by `meeple-feature` (never by `meeple-ui`).

## Running unit tests

Run `nx test meeple-data-access`.
