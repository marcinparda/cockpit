## Frontend File Naming Conventions

### PascalCase for React Component Files
Enforced by: lint (check-file/filename-naming-convention)

All `.tsx` component files use PascalCase. Example: `Tile.tsx`, `Button.tsx`, `PermissionGuard.tsx`. The lint rule accepts any alphanumeric name for `.tsx` (non-component entry files such as `main.tsx` are camelCase), so telling a component from a non-component stays with review. Tool-mandated `*.config.*` files keep the tool's spelling; middle extensions (`.spec`, `.e2e.spec`) are ignored.

### camelCase for Non-Component Files
Enforced by: lint (check-file/filename-naming-convention)

Hooks, services, utils, config, endpoints, schemas use camelCase. Example: `useUser.ts`, `fetcher.ts`, `baseApi.ts`, `queryKeys.ts`.

### Hooks Prefixed with `use`
Enforced by: lint (check-file/filename-naming-convention)

Hook files always use `use` prefix in camelCase. Example: `useUser.ts`, `usePresets.ts`, `usePermissions.ts`.

### No kebab-case for TypeScript/TSX Files
Enforced by: lint (check-file/filename-naming-convention)

Zero kebab-case `.ts`/`.tsx` source files — confirmed across all sampled directories.
