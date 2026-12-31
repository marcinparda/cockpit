# AI SDLC — Onboarding

For new/returning devs (human or AI) working in this repo. Work is tracked in **GitHub Issues** and driven by Matt Pocock's skills. No process-owning plugin, no task files in the repo. Decision record: [`docs/adr/0001-github-issues-as-work-tracker.md`](docs/adr/0001-github-issues-as-work-tracker.md).

## What lives where

| Where | What |
|---|---|
| GitHub Issues (`marcinparda/cockpit`) | Specs, tickets, bugs, progress, finished-work history |
| `CONTEXT.md` (root, created lazily) | Domain glossary only, no implementation detail |
| `docs/adr/` | Hard-to-reverse decisions that were a real trade-off |
| `docs/standards/` | All "how to write code here" rules |
| `docs/projects/`, `docs/backend/`, `docs/deployment/` | Facts about apps, the API, deployment |
| `docs/agents/` | Config the skills read: issue tracker, triage labels, domain-doc layout; the pickup run, the resolve-conflicts and repair-checks runs |
| `AGENTS.md` (root, `cockpit-api/`, `cockpit-app/`) | Pointer files: what a module is, links into `docs/` |

Old task history (`docs/tasks/`, maister era) was backfilled as closed issues labelled `archive` (#78–#83). Originals: git tag `pre-github-workflow`. Vikunja is for personal/household tasks only, not repo work.

## Skills

Matt Pocock's skills are vendored in [`.claude/skills/`](.claude/skills/README.md), so any clone has them. Some are user-only: type `/name` yourself.

| Step | Skill | Result |
|---|---|---|
| Stress-test an idea, build the domain model | `/grill-with-docs` (or `/grilling` for plain interrogation) | decisions, updates `CONTEXT.md` and ADRs |
| Write the spec | `/to-spec` (asks: split into tickets, or build directly by an agent or a human) | spec issue labelled `spec` (plus a ready label when built directly) |
| Slice it | `/to-tickets` | tracer-bullet ticket issues with blocking links |
| Sort incoming issues | `/triage` | triage labels applied |
| Build | `/implement` (drives `/tdd`, ends with `/review-fix`) | commits on a branch, review report in chat |
| Journey tests | `/journey-tests` (used by `/implement-issue` when the brief or ticket lists Journeys; red journey test first, then `/tdd` cycles) | Playwright tests per journey path |
| PR proof | `/pr-evidence` (run by `/implement-issue` after `/pr`) | Journeys comment: journey clips, screenshots |
| Issue to PR | `/implement-issue #<n>` (see The loop, step 3) | reviewed PR with its review report |
| Review | `/code-review` | standards + spec review of the diff |
| Review and fix | `/review-fix` (`/code-review`, fix what a standard or the spec dictates, re-review the fixes in rounds while Highs are found, 6 at most) | fix commits, report of every finding in tables by status, with questions for the open decisions |
| Hard bug | `/diagnosing-bugs` | root cause, regression test |
| Big, fuzzy chunk of work | `/wayfinder` | map issue + decision tickets |
| Not sure which | `/ask-matt` | router |

Also available: `/prototype`, `/research`, `/codebase-design`, `/improve-codebase-architecture`, `/resolving-merge-conflicts`, `/handoff`.

## The loop

1. Idea or bug → `/grill-with-docs` (new feature) or `/diagnosing-bugs` (bug).
2. `/to-spec`, then `/to-tickets`. Tickets that are fully specified get `ready-for-agent`; the spec keeps only `spec`. When the last ticket closes, the [Close Finished Spec](docs/agents/issue-tracker.md#specs-and-tickets) workflow closes the spec, or marks it `needs-triage` when a ticket was dropped. A ticket that only waits for other open work is [blocked](docs/agents/issue-tracker.md#blocked-by-other-work), not re-triaged.
3. `/implement-issue #<ticket>` per ticket: branch, TDD, docs, `/review-fix` rounds, fresh `master` merged in (conflicts resolved; overlapping open PRs named in the PR body, never a reason to wait), PR with `Closes #<n>` (a draft while a High fix is unchecked or a High awaits a decision), the review report posted on the PR, its checks waited for and fixed. Labelling a ticket `ready-for-agent` (by hand or through `/to-tickets`) already starts this in CI: a [pickup run](docs/agents/pickup-run.md) takes the oldest pickable ticket, one at a time.
4. Human review: you read the PR (implementation review, "Using simpler words", review report comment), answer its Needs-a-decision findings, and turn Follow-up lines into issues as you see fit (the Monday [weekly follow-up triage](docs/agents/weekly-followup-triage.md) marks the settled ones and asks about the rest in a `needs-triage` issue), then approve and merge, or decline and leave comments. Merging needs your approval; see [`docs/agents/branch-protection.md`](docs/agents/branch-protection.md). The issue closes itself on merge; the issue thread is the work log.

Before touching code, read the relevant `AGENTS.md` and `docs/standards/` for the domain (see [`docs/AGENTS.md`](docs/AGENTS.md)).

Checks are not a step you remember: hooks format each file Claude edits, and `git push` runs `make check` (`make install` enables the git hook; Claude Code sessions enable it themselves). See [`docs/standards/global/quality-gate.md`](docs/standards/global/quality-gate.md).

## Working from a phone

Start a Claude Code session on the repo from the Claude app, then type e.g. `/implement-issue #123` or `/to-spec` with your idea. The skills come from the repo's `.claude/skills/`. Or skip the session: label an issue `ready-for-agent` and a [pickup run](docs/agents/pickup-run.md) implements it in GitHub Actions and opens the PR as the bot. When `master` moves and a PR conflicts, the [resolve-conflicts run](docs/agents/resolve-conflicts.md) merges `master` into its branch for you; you review the merge commit. When a PR's checks fail, `/implement-issue` fixes them before it ends, and the [repair-checks run](docs/agents/repair-checks.md) fixes any that stay red; after two failed attempts the PR gets `ready-for-human`.
