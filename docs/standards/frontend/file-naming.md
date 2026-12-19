## Frontend File Naming Conventions

### PascalCase for React Component Files
Enforced by: review

All `.tsx` component files use PascalCase. Example: `Tile.tsx`, `Button.tsx`, `PermissionGuard.tsx`.

### camelCase for Non-Component Files
Enforced by: review

Hooks, services, utils, config, endpoints, schemas use camelCase. Example: `useUser.ts`, `fetcher.ts`, `baseApi.ts`, `queryKeys.ts`.

### Hooks Prefixed with `use`
Enforced by: review

Hook files always use `use` prefix in camelCase. Example: `useUser.ts`, `usePresets.ts`, `usePermissions.ts`.

### No kebab-case for TypeScript/TSX Files
Enforced by: review

Zero kebab-case `.ts`/`.tsx` source files — confirmed across all sampled directories.
