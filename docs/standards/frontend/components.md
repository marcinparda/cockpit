## Components

### Single Responsibility
Enforced by: review

Each component should do one thing well.

### Reusability
Enforced by: review

Design components to work across different contexts with configurable props.

### Composability
Enforced by: review

Build complex UIs by combining smaller components rather than creating monoliths.

### Clear Interface
Enforced by: review

Define explicit, documented props with sensible defaults.

### Encapsulation
Enforced by: review

Keep implementation details private; expose only what's necessary.

### Consistent Naming
Enforced by: review

Use descriptive names that indicate purpose and follow team conventions.

### Local State
Enforced by: review

Keep state as close to where it's used as possible; lift only when needed.

### Minimal Props
Enforced by: review

If a component needs many props, consider composition or splitting it.

### Documentation
Enforced by: review

Document usage, props, and examples to help team adoption.

## Project React Component Patterns

### Named Function Declarations
Enforced by: lint (react/function-component-definition, @nx/workspace-props-type-name) | review (destructured props)

Export React components as named function declarations (not arrow functions, not class components). Props typed with `<ComponentName>Props` interface, destructured in signature.

```tsx
interface TileProps { name: string; url: string; }
export function Tile({ name, url }: TileProps) { ... }
```

`@nx/workspace-props-type-name` flags a component whose props are an inline type, or a type of this file or a relative import not named `<ComponentName>Props` (library types such as `ComponentProps<'button'>` and `*.spec.tsx` test doubles are left alone). The lint rule applies to every component; unnamed wrappers (`forwardRef`, inline render callbacks) may be arrow functions, and named test doubles in `*.spec.tsx` files may be arrow functions too.

### No `dangerouslySetInnerHTML`
Enforced by: lint (react/no-danger)

Don't inject raw HTML. The two exceptions are constant or build-time HTML (parda.me's theme bootstrap script, rendered Markdown); each carries an `eslint-disable-next-line react/no-danger -- <reason>` comment.

### TanStack Query for All Server State
Enforced by: lint (@nx/workspace-query-keys-from-registry) | review

All data fetching via `useQuery`/`useMutation` in thin custom hooks (review). Every query key (a `queryKey` option, or the key argument of `getQueryData`/`getQueryState`/`setQueryData`) comes from the central `queryKeys` registry imported from `@cockpit-app/shared-react-data-access` (`libs/shared/data-access/react/src/lib/queryKeys.ts`), grouped by App: `queryKeys.habits.habit.detail(id)`. Its builders return arrays, and a shorter builder is the prefix of the longer ones (`queryKeys.habits.crossHabit()` covers every cross-habit key), so invalidate with the shorter builder. A new key goes into the registry first.

### Multi-Step Inputs Keep Their Own Picks
Enforced by: review

A control that saves each step to the server (e.g. `ClockTimePicker`: hour, then minute) keeps the steps picked so far in local state and builds the next value from them, not from its `value` prop. The prop only catches up after the save and refetch, so a fast second pick would otherwise use the stale value or be dropped.

### Zod Schema Validation on All API Responses
Enforced by: lint (@nx/workspace-no-raw-fetch)

Every API call goes through `fetcher()` which requires a Zod schema. No raw `fetch`, `XMLHttpRequest`, `navigator.sendBeacon` or HTTP client package (or its subpath) outside it, tests included; the fetcher's own `fetch` carries an `eslint-disable-next-line` with its reason, as does a test that reads a static file. Playwright's `page.request` in journey tests is the test runner's client, not an app call, and is allowed. A call that must not log the user out passes `withRedirect: false` (e.g. the habits VAPID key) instead of bypassing the fetcher. A failed response throws `HttpError` (exported by the fetcher; `status`, `body`, message `HTTP <status>: <statusText> - <body>`): react to a failure with `error instanceof HttpError && error.status === 404`, never by searching the message. ZodError caught and rethrown with `[ZOD ERROR]` prefix. Source: `fetcher.ts`, `baseApi.ts`.

```ts
export const currentUserSchema = z.object({ ... }).transform(data => data as UserInfoResponse);
baseApi.getRequest(AUTHENTICATION_ENDPOINTS.user(), currentUserSchema);
```

### Endpoint Constants as SCREAMING_SNAKE_CASE Objects
Enforced by: lint (@nx/workspace-no-inline-api-paths) | review

API endpoint paths in dedicated `endpoints.ts` as typed const objects with arrow function entries (the arrow entries are review). Never hardcode paths inline: outside an `endpoints.ts`, lint fails a string or template literal that starts an API path (`/api/...`, `http://localhost:<port>/api/...` or a Playwright glob `**/api/...`), and every top-level const in an `endpoints.ts` must be SCREAMING_SNAKE_CASE. Journey-test helpers take their base paths from `apps/<app>-e2e/src/endpoints.ts` too, but may extend a base inline (`${API_URL}/freezes`) instead of adding an entry per sub-path: a wrong path fails the test. `*.spec.*` files may spell out paths, so tests pin the real wire contract; public links such as `https://api.parda.me/api/docs` are pages, not calls.

```ts
export const AUTHENTICATION_ENDPOINTS = {
  login: () => "/api/v1/authentication/sessions/login",
} as const;
```

## UI Design System

### Primitives
Enforced by: audit

Shared component primitives live in `@cockpit-app/shared-react-ui` (shadcn/ui-style, Radix UI + Tailwind + CVA) — see `libs/shared/ui/react/README.md` for the add-component process. A primitive goes there once two Apps need it (the promotion rule in [architecture.md](architecture.md)); until then it lives in that App's UI lib (e.g. `Spinner`, `Sheet` in `habits-ui`; `TabBar` and `Textarea` moved to Shared UI when CV adopted them, `Switch` when Meeple did). Never copy a primitive between Apps: promote it.

### Page-Level Blocks
Enforced by: review

Source page-level blocks from [shadcnui-blocks](https://www.shadcnui-blocks.com/blocks): inspect the preview HTML (Playwright or devtools), then adapt using primitives from the shared lib — never hand-roll a block that already exists there.

### Stack With Gap, Not Space
Enforced by: lint (@nx/workspace-class-name-bans)

Space a column of form fields and buttons with `flex flex-col gap-*`, not `space-y-*`. `space-y` works by margins on every child but the last, and `Button` has `transition-all`, so when a child appears later (a button shown after a fetch, an error) the button above it animates its margin from 0 and looks glued to the new one; a gap is fixed.

### Dark Mode
Enforced by: lint (@nx/workspace-class-name-bans) | review

System preference detected in `index.html` via `prefers-color-scheme`, applied as a `.dark` class on root. All components use CSS variables that swap under `.dark` — never hardcode light-only colors in component styles (`@nx/workspace-class-name-bans` flags an opaque `white` or `50`-`300` shade on a surface or border, and `black` or a `700`-`950` shade on text, with no `dark:` variant of the same utility; parda.me is exempt, and a colour that is meant to stay fixed carries an `eslint-disable-next-line` with its reason). A surface that must stay light in dark mode (e.g. the CV document, a paper page) is pinned by re-declaring the light tokens on its subtree in a scoped class (`cv-light`), not by hardcoding colors on each child, so shared components inside it (`Badge`) come out light too. Exception: parda-me uses Tailwind palette colours with `dark:` utilities and a `data-theme` attribute instead of swapped tokens (see `css.md`, "parda.me Dark Mode"), so it keeps its own copy of the theme toggle in `SiteLayout`: Shared UI's `ThemeToggle` sets `.dark`, reads storage in its first render (a hydration mismatch on prerendered pages) and saves on mount (the system setting stops deciding). Keep the copy looking like the shared one (ghost icon button, moon in light, sun in dark, `aria-label="Toggle dark mode"`).
