# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies. Never pass `--assignee`: an assignee means someone is working on the issue, and the [pickup run](pickup-run.md) skips assigned `ready-for-agent` issues. Assignees go on PRs (`/pr`), not new issues. A Claude Code hook (`.claude/hooks/block-assigned-issue-create.py`) blocks `gh issue create` with an assignee.
- **Read an issue**: `gh issue view <number> --comments`, filtering comments by `jq` and also fetching labels.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Specs and tickets

A **spec** is an issue labelled `spec` ([labels](triage-labels.md#the-spec-label)); its **tickets** are the issues whose `## Parent` section links it. A spec without tickets is built directly. A spec with tickets is only a parent.

When an issue closes, the [Close Finished Spec](../../.github/workflows/close-finished-spec.yml) workflow (no Claude; the decision is [`close_finished_spec.py`](../../.github/actions/close-finished-spec/close_finished_spec.py)) looks at its parent. It acts only when the parent is open, has `spec` and all its tickets are closed:

- No triage label (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`) and every ticket completed: it closes the spec with a comment listing the tickets.
- No triage label and a ticket closed as not planned: the spec stays open, gets `needs-triage` and a comment naming the dropped tickets.
- A triage label: it leaves the spec alone. `/triage` lists open specs whose tickets are all closed, and the maintainer closes them.

Closing an issue without a parent, or with sibling tickets still open, changes nothing.

## Blocked by other work

An issue that only waits for other open work (a PR or in-progress issue changing the same code) is **blocked**, not unready: it keeps its label and gets a blocker, and the [pickup run](pickup-run.md) skips it until the blocker closes.

- The blocker is the issue the overlapping PR closes, or the in-progress issue itself, recorded as a native `blocked_by` dependency (recipe under Wayfinding operations below).
- When the PR closes no issue, put the PR on a `Blocked by: #<pr>` line at the end of the issue's body.
- A PR closed without merging leaves its issue open, so that issue keeps blocking.
- `/to-tickets` links only real dependencies, not expected overlaps.

In a pickup run, `hand-back.sh <issue> blocked '<reason>' --blocker <issue>` (or `--blocker-pr <pr>`) does this and unassigns the bot; a local `/implement-issue` and `/triage` record it by hand.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh pr list --state open --json number,title,body,labels,author,authorAssociation,comments` then keep only `authorAssociation` of `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, or `NONE` (drop `OWNER`/`MEMBER`/`COLLABORATOR`).
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (`gh api` on the sub-issues endpoint). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## Repo specifics

- Repo: `marcinparda/cockpit`. Vikunja is for personal/household tasks only, never for repo work.
- Backfilled history: closed issues with label `archive` (see ADR 0001). Search them with `gh issue list --state closed --label archive`.
- Use conventional-commit style titles (`feat(habits): ...`, `fix(api): ...`).
