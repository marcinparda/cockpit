## Test Tiers

### Glossary
Enforced by: review

- **Unit test**: any Vitest or pytest test, in-process, no browser. It may use real collaborators and mocks only the I/O boundary. An **API route test** (a test through the ASGI client, see [API Endpoints Tested Over HTTP](#api-endpoints-tested-over-http)) is a named kind of Unit test.
- **E2E test**: a browser drives an App against the real API, database, Redis and real (or staging) external services. Nothing is faked.
- **Mocked E2E test**: a browser test in which something is faked: the API's responses via Playwright route interception, or (later) an external service via a stub server.
- _Avoid_: bare "integration test", "frontend/backend integration test". Say which tier you mean.

### E2E First
Enforced by: review

Write an E2E test wherever the real stack can produce the path. Drop to a Mocked E2E test only for what it can't produce (an API 500, a timeout), and fake only that: intercept the one request that has to fail and let everything else, login included, hit the real stack. So both tiers run against the stack.

### Journeys Only
Enforced by: review

Journey tests cover user journeys only, never component variants (e.g. a label's colour per variant). Those stay in Unit tests.

### File Suffixes
Enforced by: script (scripts/standards-checks/frontend-workspace)

E2E tests are `*.e2e.spec.ts`; Mocked E2E tests are `*.mocked-e2e.spec.ts`.

## Test Writing

### Test Behavior
Enforced by: review

Focus on what code does, not how it does it, to allow safe refactoring.

### Clear Names
Enforced by: review

Use descriptive names explaining what's tested and expected (`shouldReturnErrorWhenUserNotFound`).

### Mock External Dependencies
Enforced by: review

Isolate tests by mocking databases, APIs, and external services.

### Mock Data via Factories
Enforced by: review

Build entity mock data with `createXMock(overrides)` factory functions, not hand-rolled literals or shared module-level objects.

- One factory per entity, e.g. `mocks/habit.ts` exporting `createHabitMock`.
- Each call returns a fresh object (no shared references) built from defaults, with `overrides` spread last so they win.
- Use a random default id (`crypto.randomUUID()` in TS, `uuid4()` in Python) where an id field exists; everything else gets a sensible fixed default. Everything is overridable.
- Call inline at point of use: `createHabitMock({ type: 'boolean' })`.
- Python equivalent: a `make_x(**overrides)` function in `tests/factories.py`, same rules — fresh object per call, overrides win.
- Existing factories: `cockpit-api/src/tests/factories.py`; Habits, Store, the Dashboard and Meeple export theirs (`createHabitMock` / `createCategoryMock`, `createStoreEnvelopeMock` / `createStoreMetaMock`, `createTileMock`, `createNarratorGameMock` / `createNarratorRecordingMock`) from the test-only entry points `@cockpit-app/habits-data-access/testing`, `@cockpit-app/store-data-access/testing`, `@cockpit-app/cockpit-data-access/testing` and `@cockpit-app/meeple-data-access/testing`, parda.me its `createEntrySummaryMock` / `createArticleMock` from `@cockpit-app/parda-me-data-access/testing` (a `src/testing.ts` with its own `tsconfig.base.json` path), which keeps fixtures out of the production barrel and unaffected by `vi.mock` of the main barrel. `@cockpit-app/shared-react-data-access/testing` does the same for `createUseUserResultMock(data, isLoading)`, the `useUser()` result App specs spy with. To mock one hook of a barrel and keep the rest real, spread `importOriginal()` in the `vi.mock` factory. A ui lib spec can't import data-access, so it builds its own fixtures for the narrow prop shape the component takes. CV exports `createCVDataMock` / `createHeaderDataMock` / `createPresetMock` from `@cockpit-app/cv-util/testing` instead: a util lib, so `cv-ui`, `cv-data-access` and `cv-feature` specs all share one set.
- For a one-off single-field override with no reuse, a plain object literal is fine — don't force a factory for it.

### Fast Execution
Enforced by: review

Keep unit tests fast (milliseconds) so developers run them frequently.

### Risk-Based Testing
Enforced by: review

Prioritize testing based on business criticality and likelihood of bugs.

### Balance Coverage and Velocity
Enforced by: review

Adjust test coverage based on project needs and team workflow.

### Critical Path Focus
Enforced by: review

Ensure core user workflows and critical business logic are well-tested.

### Appropriate Depth
Enforced by: review

Match edge case testing to the risk profile of the code.

## Project Test Setup

### Vitest with jsdom for React/Vite Apps
Enforced by: review

React and Vite-based apps use Vitest with `environment: 'jsdom'`. Test targets are inferred by the `@nx/vitest` plugin in `nx.json`. Source: `nx.json`, each package's `vite.config.mts`.

### Coverage via V8 Provider
Enforced by: review

`@vitest/coverage-v8`. Source: `vite.config.mts`, `package.json`.

### `.spec.ts(x)` Suffix
Enforced by: lint (check-file/filename-blocklist)

Frontend test files use the `.spec.tsx` or `.spec.ts` suffix; `.test.*` files fail lint.

### `describe/it/expect` with Testing Library
Enforced by: review

Frontend component tests use Vitest `describe`/`it`/`expect` + `@testing-library/react` (`render`, `screen`, `getByText`). Co-locate test file with source as sibling.

```tsx
import { describe, it, expect } from "vitest";
describe("Button", () => {
  it("renders children", () => {
    render(<Button>Click me</Button>);
    expect(screen.getByText("Click me")).toBeInTheDocument();
  });
});
```

### Pytest Asyncio Auto Mode
Enforced by: test (src/tests/architecture/test_test_style.py)

Python tests use `asyncio_mode = auto` — no explicit `@pytest.mark.asyncio` markers needed. Source: `pyproject.toml [tool.pytest.ini_options]`.

```python
async def test_something():  # works without @pytest.mark.asyncio
    result = await some_async_fn()
    assert result is not None
```

### API Endpoints Tested Over HTTP
Enforced by: review

A service test does not cover the router: a response model built with the wrong field name only fails there, as a 500 after the change is committed (#235). Give each new or changed endpoint at least one test through the ASGI client: the `client` fixture in `cockpit-api/src/tests/conftest.py` overrides `get_db` and `get_current_user` (non-admin `mock_user`). For an admin-only endpoint, set `test_app.dependency_overrides[get_current_user] = lambda: mock_admin_user` in the test. Patch at the DB boundary (`src.services.<module>.service.repository.*`) so router and service run for real (tests hash passwords with `BCRYPT_ROUNDS=4`, so real hashing stays fast), and assert status and JSON body. Example: `cockpit-api/src/tests/users/test_router.py`.

### Playwright for Browser Tests
Enforced by: review

E2E and Mocked E2E tests use Playwright (`@nx/playwright` plugin in `nx.json`). Tiers, rules and file suffixes: [Test Tiers](#test-tiers).

### Running Journey Tests
Enforced by: review

Each App's journey tests live in its own Nx project `cockpit-app/apps/<app>-e2e`, whose Playwright config has one project per tier (`e2e`, `mocked-e2e`), matched by file suffix. Today `store-e2e`, `cockpit-e2e`, `habits-e2e`, `cv-e2e`, `meeple-e2e`, `year-goals-e2e`, `login-e2e` and `parda-me-e2e` exist; `year-goals-e2e` has both tiers (its mocked journey fakes the permissions response of a User without Year Goals access); `meeple-e2e` has only the `e2e` tier and serves Meeple from its build (the offline journey needs the service worker); `login-e2e` has only the `mocked-e2e` tier (the Login App's magic link journeys fake the whole API, so it needs no stack). `parda-me-e2e` has only the `e2e` tier and needs no stack either: its `serve.sh` prerenders the site from `fixtures/content` and serves it with the production nginx config in Docker (port 4300), so the tests run against what the Pi serves.

- `make e2e-stack`: boots a fresh API dev stack (API, Postgres, Redis), runs the migrations (they seed the admin) and `scripts/seed_redis_store.py`. **It resets the dev stack's data volumes.** Local dev data is disposable (production lives on the Pi, never on a dev machine), so run it without asking first: wiping it is the expected cost of a fresh stack. It writes `cockpit-api/.env` from the template (throwaway Redis password, CORS for every App) when none exists, and mounts a throwaway Vault (`cockpit-api/.e2e-notes`) instead of `/data/notes`.
- `make app-e2e APP=<app>`: the journey tests of `<app>-e2e`, for any App that has one, with no Makefile edit for a new one. It runs `e2e-stack` first, except for the Apps in the Makefile's `E2E_NO_STACK_APPS` (`login`, `parda-me`: Login mocks its API, parda.me has none); add an App there when its journeys need no stack. Nx starts the App's dev servers (Login on 4202, Dashboard on 4203, Store on 4205, ...), or reuses running ones. A missing or unknown `APP` fails and lists the Apps that have journey tests. Switches, which combine:
  - `PROJECT=e2e` or `PROJECT=mocked-e2e` runs one tier. Tiers that need the stack need it ([E2E First](#e2e-first)).
  - `HEADED=1` shows the browser: watch a run go by, or see why a test fails.
  - `UI=1` opens Playwright's UI mode: pick tests, step through them, and see the DOM, actions and network per step. Use it while writing or debugging a journey; the run waits for you to close it.
  - Both need a display, so they are for the owner's machine; an agent or CI run uses neither.
- `make app-e2e-affected`: the journey tests of every `*-e2e` project `nx affected` picks since `BASE`, one project at a time, against a stack `make e2e-stack` already booted. It sees `cockpit-app/` changes only; App Checks also runs the projects an API change needs ([CI/CD](../../deployment/CICD.md)).
- `make e2e-down` stops the stack.
- First run on a machine: `npx playwright install chromium` from `cockpit-app/`.

With `CI` set, each Playwright config records no traces (video is off everywhere by default) and adds the `github` reporter, so a failure shows as an annotation with its error. A new `*-e2e` project copies this from `store-e2e`'s config.

Each `*-e2e` project names the Apps it tests in `implicitDependencies`. It inherits their API map ([API map](../frontend/architecture.md#ui-and-feature-libraries)), so a PR that changes an API service a tested App calls runs its journey tests in CI.

Tests log in through the Login App as the admin the migrations seed (`admin@example.com`), with real Session cookies. The login steps and the admin's credentials live once, in the test-only library `@cockpit-app/shared-e2e-login` (`libs/shared/e2e-login`, tagged `scope:shared`, so every `*-e2e` project may import it and no App ships it). Each project's `src/login.ts` only passes its start address and what must show after login, so a changed Login form is one edit. Each test creates what else it needs and never relies on another test's data; the stack is fresh every run.

## Coverage Thresholds

### 80% Minimum Coverage Required
Enforced by: test (coverage thresholds: fail_under, vite.config.mts) | script (scripts/standards-checks/frontend-workspace)

Both `cockpit-app` and `cockpit-api` must maintain ≥80% coverage across lines, functions, branches, and statements. `make check-app` and `make check-api` enforce the thresholds on push and in CI ([quality gate](../global/quality-gate.md)).

- **cockpit-app**: Thresholds set per-package in each `vite.config.mts` under `test.coverage.thresholds`; Vitest fails the run below them. To run one app's tests with coverage: `npx nx test <app> --coverage`.
- **cockpit-api**: Threshold set in `pyproject.toml` under `[tool.coverage.report] fail_under = 80`. Coverage runs automatically via `addopts = "--cov=src"` in `[tool.pytest.ini_options]`.

When a `cockpit-app` metric is below threshold:

1. Find the lowest-covered files: `npx vitest run --config apps/<app>/vite.config.mts --coverage --coverage.reporter=json-summary` (from `cockpit-app/`), then inspect `coverage/apps/<app>/coverage-summary.json`.
2. Add tests for the lowest-covered files and functions first: the biggest threshold gain per test.
3. Re-run until all metrics pass.

When adding a new `cockpit-app` package, include coverage thresholds in its Vite config:

```ts
coverage: {
  provider: 'v8' as const,
  thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
  include: ['src/**/*.{ts,tsx}'],
  reporter: ['text-summary', 'lcov'],
}
```

### Mocking a lib barrel
Enforced by: review

When a component imports hooks from a lib barrel (e.g. `@cockpit-app/habits-data-access`), mock the barrel once and keep the real exports: `vi.mock('<lib>', async (importOriginal) => ({ ...(await importOriginal<object>()), useX: vi.fn() }))`, then `import * as dataAccess from '<lib>'` and `vi.mocked(dataAccess.useX)`. Don't `await import('<lib>')` in tests: Nx lint treats it as lazy-loading the lib. Lib ESLint configs enforce `import/first`, so put imports above `vi.mock` (it is hoisted anyway).

### Driving Radix components in jsdom
Enforced by: review

Shared `Select` (Radix) needs `hasPointerCapture`, `setPointerCapture`, `releasePointerCapture` and `scrollIntoView` stubs in the project's `setupTests.ts` (see `libs/habits/feature/setupTests.ts`). Open it with `userEvent.click(trigger)` then `userEvent.click(findByRole('option', { name }))`; `fireEvent.change` does nothing. `Sheet` (`habits-ui`, Radix Dialog) closes on Escape (`userEvent.keyboard('{Escape}')`); overlay clicks are covered in the `Sheet` spec, not per sheet.
