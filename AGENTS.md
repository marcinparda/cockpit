# Cockpit Monorepo

Personal agent platform. Three projects:

- **`cockpit-api/`** — Python/FastAPI backend. MCP server, REST API, integrates Vikunja, Actual Budget, brain notes. Deployed as Docker container on Raspberry Pi. See [`cockpit-api/AGENTS.md`](cockpit-api/AGENTS.md).
- **`cockpit-app/`** — Nx monorepo of React web apps (login, cockpit, cv, store, habits, meeple, year-goals, parda-me). Each app deployed as separate Docker container on Raspberry Pi. See [`cockpit-app/AGENTS.md`](cockpit-app/AGENTS.md).
- **`reservations-demo/`** — local showcase of a small system of services (gateway, Reservations, frontend). Docker Compose, not deployed, separate from Cockpit's login and Permissions. See [`docs/projects/reservations-demo/README.md`](docs/projects/reservations-demo/README.md).

## Makefile

Root `Makefile` wraps both projects. Read it when you need to run some commands. `make check` is the quality gate: hooks run it on push and format each edited file ([`docs/standards/global/quality-gate.md`](docs/standards/global/quality-gate.md)).

## Documentation

All docs live under [`docs/`](docs/). See [`docs/AGENTS.md`](docs/AGENTS.md) for high-level map of what's inside (standards, projects, backend, deployment, agents, adr, ontology) and [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) for where new documentation belongs and how to slice it into the right folder.

Module `AGENTS.md` files (this file, `cockpit-api/AGENTS.md`, `cockpit-app/AGENTS.md`) only describe what each module _is_ — its purpose, frameworks, ports, and pointers into `docs/`. All coding conventions and "how to write code here" rules live in `docs/standards/` — check there first, don't duplicate rules per-module.

If you notice a recurring pattern, fix, or convention during implementation that isn't yet captured in standards — add it to the relevant `docs/standards/` file directly.

## AI Workflow

Work is tracked in **GitHub Issues** (`marcinparda/cockpit`), driven by the Matt Pocock skills (vendored in `.claude/skills/`). Read [`onboarding.md`](onboarding.md) for the flow. Past task history lives in closed issues labelled `archive` (originals at git tag `pre-github-workflow`).

## Agent skills

### Issue tracker

GitHub Issues via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), plus `spec` for a parent spec (built from its tickets, or directly when it has none). An issue waiting for other open work is blocked by a `Blocked by` link set while planning, not re-triaged; overlapping open work never blocks it. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `CONTEXT.md` + `docs/adr/`. See `docs/agents/domain.md`.
