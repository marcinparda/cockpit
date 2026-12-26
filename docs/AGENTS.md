# docs/

All project documentation lives here, one tree, no per-module doc folders.

**Read [`CONTRIBUTING.md`](CONTRIBUTING.md) first** — where new docs belong and how folders are sliced.

## Folders

Every folder below has its own `AGENTS.md` pointer index — read that first when entering the folder.

- [`standards/`](standards/AGENTS.md) — coding conventions, "how to write code here" (global, frontend, backend, testing).
- [`projects/`](projects/AGENTS.md) — facts about each app/service (purpose, ports, stack): `cockpit`, `cv`, `habits`, `login`, `meeple`, `parda-me`, `year-goals`, `store`, `reservations-demo`, `actual`, `langfuse`, `vikunja`.
- [`backend/`](backend/AGENTS.md) — `cockpit-api`-specific reference: architecture, MCP server, upstream API specs, dev commands.
- [`deployment/`](deployment/AGENTS.md) — CI/CD, production stack, GitHub secrets — repo-wide deployment mechanics.
- [`agents/`](agents/AGENTS.md) — config for the engineering skills: issue tracker (GitHub), triage labels, domain-doc layout, `master` branch protection and the agent bot account, the pickup run that implements `ready-for-agent` issues in CI, the resolve-conflicts run that fixes conflicting PRs, the repair-checks run that fixes PRs with failed checks.
- [`adr/`](adr/AGENTS.md) — architecture decision records (e.g. [0008](adr/0008-pr-media-via-user-attachments.md): PR media as `user-attachments` videos).
- [`ontology/`](ontology/AGENTS.md) — ontology/graph config artifacts (scripts, seed data, JSON).

Module `AGENTS.md` files (root, `cockpit-api/`, `cockpit-app/`) are pointer files only — they link here, never restate content.
