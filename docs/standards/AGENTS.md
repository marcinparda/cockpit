# Documentation Index

This is a pointer index only — content lives in each linked file, not here. See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) for where new docs belong.

## Project Documentation

Located in [`docs/projects/`](../projects/). `cockpit/` covers the whole monorepo + main app (vision, tech stack, architecture). Every other app/service has its own sibling folder: in-monorepo apps `cv/`, `habits/`, `login/`, `parda-me/`, `store/`; external services `actual/`, `langfuse/`, `vikunja/`.

## Technical Standards

### Global (`docs/standards/global/`)

- [`coding-style.md`](global/coding-style.md)
- [`commenting.md`](global/commenting.md)
- [`containers.md`](global/containers.md)
- [`conventions.md`](global/conventions.md)
- [`error-handling.md`](global/error-handling.md)
- [`formatting.md`](global/formatting.md)
- [`minimal-implementation.md`](global/minimal-implementation.md)
- [`quality-gate.md`](global/quality-gate.md): what enforces format, lint, typecheck and tests (`make check`, hooks, CI)
- [`validation.md`](global/validation.md)

### Frontend (`docs/standards/frontend/`)

- [`accessibility.md`](frontend/accessibility.md)
- [`architecture.md`](frontend/architecture.md)
- [`components.md`](frontend/components.md)
- [`css.md`](frontend/css.md)
- [`file-naming.md`](frontend/file-naming.md)
- [`formatting.md`](frontend/formatting.md)
- [`responsive.md`](frontend/responsive.md)
- [`typescript.md`](frontend/typescript.md)

### Backend (`docs/standards/backend/`)

- [`api.md`](backend/api.md)
- [`architecture.md`](backend/architecture.md)
- [`logging.md`](backend/logging.md)
- [`migrations.md`](backend/migrations.md)
- [`models.md`](backend/models.md)
- [`operations.md`](backend/operations.md)
- [`python.md`](backend/python.md)
- [`queries.md`](backend/queries.md)

### Testing (`docs/standards/testing/`)

- [`test-writing.md`](testing/test-writing.md): test-tier glossary (Unit, E2E, Mocked E2E), E2E-first and journeys-only rules, file suffixes, test setup, coverage

## Enforcement Markers

Every rule heading (and every ADR) carries one line `Enforced by: lint (<rule>) | test (<test>) | script (<check>) | audit | review`. `lint`, `test` and `script` fail `make check`; `audit` is judged by the architecture audit; `review` is left to `/code-review`. When a rule gains a mechanical check, move its marker to match.

## Updating Documentation

- Add/remove a file here whenever a standards file is added, removed, or renamed — this list must stay accurate.
- Don't restate a file's content here; link to it. If you find yourself summarizing, delete the summary.
- Give every new rule heading an `Enforced by:` line.
- New patterns discovered during implementation go directly into the relevant standards file.
