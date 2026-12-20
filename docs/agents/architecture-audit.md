# Architecture audit: a weekly AI check of the code against the docs

[`.github/workflows/architecture-audit.yml`](../../.github/workflows/architecture-audit.yml) compares the code with the rules and ADRs marked `Enforced by: audit` ([markers](../standards/AGENTS.md)) and with the descriptive docs, and keeps one rolling issue titled **Architecture drift** up to date. It never blocks a merge: it never runs on PRs and starts no check.

## When it runs

Every Monday at 05:17 UTC (`schedule`), and by hand (`workflow_dispatch`: Actions tab, or `gh workflow run architecture-audit.yml`). A manual run only works once the file is on `master`. One audit at a time (concurrency group `architecture-audit`).

## Access

It uses `anthropics/claude-code-action` with the `CLAUDE_CODE_OAUTH_TOKEN` secret, like the [pickup run](pickup-run.md). The job's `GITHUB_TOKEN` has `contents: read` and `issues: write`, so it reads the repo and writes only to issues. Claude's tools are limited to reading files, `git log`/`git ls-files` and `gh issue` commands.

## Scope

Every run reads all of it and records its run time in the issue body; there are no incremental audits.

- Rules and ADRs with `Enforced by: audit` (superseded ADRs skipped).
- Descriptive docs: `docs/backend/`, `docs/deployment/`, `docs/projects/`, `docs/ontology/`, the module `AGENTS.md` files and `CONTEXT.md`.
- Not in scope: `docs/agents/` and the standards that aren't marked `audit`.

The list is fixed in the workflow's prompt; add a docs folder there when it should be audited.

## Findings

Each finding has one kind:

- **code broke the rule**
- **stale doc**
- **undocumented architecture choice**: only big, clearly missing items (new app, library scope, backend service domain, container, external integration, scheduled workflow, permission feature). The test: would a newcomer reading only the docs picture the system's shape wrongly? Naming, internal patterns, helpers and anything inside one module never count.

And it gives the rule or doc, file and line, one sentence, and the suggested side to fix (code or doc). At most 10 findings in one list, ranked: ADR violations, architecture standards, stale or missing architecture docs, the rest.

## The drift issue

One open issue titled `Architecture drift`, labelled `needs-triage`. A run replaces its body, or opens the issue when none is open, and closes it when there are no findings. Triage a finding like any other issue; findings are not auto-fixed.
