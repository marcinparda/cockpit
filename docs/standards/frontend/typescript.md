## TypeScript Configuration Standards

### TypeScript Strict Mode
Enforced by: script (nx typecheck, tsconfig.base.json strict)

Enable `strict: true` plus `noImplicitOverride`, `noImplicitReturns`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch`. Source: `tsconfig.base.json`.

### ES2022 Target
Enforced by: script (nx typecheck, tsconfig.base.json target)

Compile to ES2022 module format. Source: `tsconfig.base.json` target/module: ES2022.

### Consistent File Name Casing
Enforced by: script (nx typecheck, forceConsistentCasingInFileNames)

`forceConsistentCasingInFileNames: true`. Source: `tsconfig.base.json`.

### Path Aliases for Cross-Library Imports
Enforced by: review | script (scripts/standards-checks/frontend-workspace)

Always use `@cockpit-app/*` path aliases for cross-library imports. Never use relative paths across library boundaries. One exception: parda-me's `react-router.config.ts` imports `parda-me-data-access`'s `prerender` module by a relative path held in a variable, because Nx and React Router load that file without the aliases ([ADR 0010](../../adr/0010-parda-me-prerendered-react-router.md)). Aliases declared in `tsconfig.base.json`. Source: `tsconfig.base.json` paths, confirmed in 15+ call sites. Project-level `tsconfig*.json` must not set `compilerOptions.paths`/`baseUrl`: they replace (not merge with) the workspace map and break `typecheck`. CI runs the inferred Nx `typecheck` target (from the `@nx/js/typescript` plugin in `nx.json`) on every affected project. A React Router App (parda-me) overrides it in its `project.json` to run `react-router typegen` before `tsc`, since its route modules import the generated `+types`. Every `vite.config` resolves the aliases with `tsconfigPaths({ projects: [path.resolve(__dirname, '<rel>/tsconfig.base.json')] })` from `vite-tsconfig-paths` (Nx 24 made `nxViteTsPaths()` an inert stub). Point it at the base file, not the project tsconfig, so a project can build another lib's sources.

```ts
// Correct
import { cn } from '@cockpit-app/shared-utils';
// Wrong
import { cn } from '../../shared/utils/src';
```

### `interface` for Object Shapes, `type` for Aliases
Enforced by: lint (@typescript-eslint/consistent-type-definitions)

Use `interface` for component props, hook return types, structured data. Use `type` for unions, simple aliases, and Zod-inferred types.

```ts
interface TileProps { name: string; description: string; }
export type UserRole = z.infer<typeof rolesResponseSchema>[number];
```

### Frontend Config Is Public, Typed, and Selected by Build Mode
Enforced by: review

Frontend config is bundled into client JS, so it is public. Never put credentials in it and never inject it from a CI secret. Keep one `Environments` interface with a `development` and a `production` object committed in `libs/shared/utils/src/lib/environments/environments.ts`, picked by `import.meta.env.PROD` (Vitest's `MODE=test` falls back to development). The shared type makes key drift a compile error. Projects that compile this file need `"module": "esnext"` for `import.meta`.

### Errors Go Through The Shared Logger
Enforced by: test (`libs/shared/utils/src/lib/errorReporting/`), script (scripts/standards-checks/frontend-workspace)

Log with `logger` from `@cockpit-app/shared-utils`, never `console` in App code. In development it writes to the console; in production `logger.error` reports to Grafana with the App, version and route (`logger.debug` and `logger.warn` never do). Pass the `Error` itself as an argument: the message and that error are reported, other arguments never are, because they may hold content. Never put a form value, Note, Task or transaction content, token or email address into a message. Every string is scrubbed before sending, but that is the last line of defence, not the first. A new App behind login calls `startErrorReporting('<app>')` first in `main.tsx` and passes `reactErrorHandlers` to `createRoot`; parda.me and Storybook never do. [How reporting works](../../deployment/OBSERVABILITY.md#web-app-errors).
