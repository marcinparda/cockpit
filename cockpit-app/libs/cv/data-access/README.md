# cv-data-access

CV API layer over the key-value store (`/api/v1/store/<preset>/cv/<section>`, registry at `/api/v1/store/registry/cv/presets`).

- **Exports**: `useCVData(presetId)` (CV content, dirty tracking, save) and `usePresets()` (registry, selection synced to `?preset=`, create, archive).
- **Internal**: `cvStoreApi` / `presetApi` (store calls), `defaultCVData` (built-in content used before the store loads and by Reset).

Tags: `scope:cv`, `type:data-access`.

## Running unit tests

Run `nx test cv-data-access`.
