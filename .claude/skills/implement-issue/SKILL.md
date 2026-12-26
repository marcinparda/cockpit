---
name: implement-issue
description: "Take a GitHub issue from branch to reviewed PR: branch, /tdd build, docs, /review-fix loop, PR via /pr with Closes #n (draft when a High fix is unchecked or awaits a decision), review report posted on the PR."
disable-model-invocation: true
---

Implement GitHub issue `$ARGUMENTS` end to end, ending on an open PR carrying its own review, with green checks. The issue closes itself when the PR merges.

Tracker operations use the `gh` CLI (`docs/agents/issue-tracker.md`). Where a GitHub MCP server is connected, its issue and PR tools do the same job; `gh` is the default.

## 1. Read the issue

`gh issue view <n> --comments`. A bare number or a title: resolve a title with `gh issue list --search`. Stop and report back if the issue is `needs-triage`, `needs-info`, `ready-for-human`, or `wontfix`; for `needs-triage`, point the user to /triage.

A `spec` issue is built directly only when it has no open tickets (the open issues whose `## Parent` section links it). With open tickets, stop and report back, naming the tickets: the work is in them. Keep the issue's labels as they are.

The **spec** comes from one of two sources:

- **Agent Brief**: when the issue has an Agent Brief comment, the latest one is the spec.
- **Ticket**: otherwise the issue body is the spec, read together with the issue its `## Parent` section links, which carries the wider context.

Then check for related work before building:

- Read the parent spec and every ticket the issue links (`Blocked by`, `## Parent`, mentions).
- List open PRs (`gh pr list --state open`) and in-progress issues (`gh issue list --state open --assignee '*'`) and look for any, other than this issue and its own PR, touching the same files or area as the spec.

Stop and report back instead of building on an **overlap** (an open PR or in-progress issue changes the same code) or a **conflict** (the parent or a linked ticket contradicts the spec, or already did the work). Name what overlaps and why.

An overlap alone is not a reason to re-triage: the issue is **blocked**, not wrong. Record the blocker and keep the issue's labels:

- The blocker is the issue the overlapping PR closes (`gh pr view <pr> --json closingIssuesReferences`), or the in-progress issue itself. Record it as a native `blocked_by` dependency (recipe: `docs/agents/issue-tracker.md`).
- When the PR closes no issue, add a `Blocked by: #<pr>` line to the end of this issue's body instead.
- A PR closed without merging leaves its issue open, so that issue keeps blocking.
- When the blocker can't be recorded, say so in the report and point the user to /triage rather than leave the issue pickable.

A conflict, or an overlap together with a conflict, is not a block: report back as before, the issue stays for /triage.

Done when the acceptance criteria are listed, each maps to a seam you can test, and the related-work check found no overlap or conflict.

## 2. Branch

```
git switch master && git pull --ff-only && git status --short
```

The working tree must be clean; report anything dirty and wait. Then branch off `master` as `<prefix>/<n>-<kebab-title>`, with prefix `feature/`, `bugfix/`, `refactor/` or `docs/` by the issue's category: `bugfix/162-habits-period-picker-flaky-test`.

## 3. Build

When the brief or ticket lists **Journeys** (under Test seams), use /journey-tests: it drives /tdd. Otherwise use /tdd where possible. The seams the spec lists are the pre-agreed seams: the user approved them with the spec. Read the relevant `AGENTS.md` and `docs/standards/` for the area first. Commit.

## 4. Docs

Walk `docs/AGENTS.md` and update every doc whose subject the diff touches.

Done when each changed behaviour is either reflected in a doc or consciously needs none. Commit.

## 5. Review and fix with /review-fix

Run /review-fix with `master` as the fixed point and the issue as the spec source.

Done when /review-fix has returned its report.

## 6. Merge fresh master, then open the PR with /pr

Right before opening the PR, bring the branch up to date: `git fetch origin master && git merge origin/master`. A merge commit, never a rebase. When it conflicts, resolve it with /resolving-merge-conflicts, which ends with `make check` passing and the merge committed. Keep a list of the files that conflicted and how each was resolved.

Done when the branch holds `origin/master` and `make check` passes on it.

Run /pr. When you resolved conflicts, ask /pr to add a `### Merge conflicts` section to the body's implementation review, naming each file and how it was resolved. The body carries the implementation review, checked against the diff and the spec. When the report has an **Unchecked high** table, or a High row in **Needs a decision**, ask /pr to open the PR as a draft.

Done when /pr has printed the PR URL, and the PR is a draft exactly when the report holds a High in either section.

## 7. Post review

Post the /review-fix report on the PR, as it stands (its questions, sections and tables unchanged), as one **summary comment**. Write `> *This review was generated by AI.*` followed by the report to `<scratchpad>/review-comment.md`, then run `gh pr comment <pr> --body-file <scratchpad>/review-comment.md`.

Done when `gh pr view <pr> --comments` shows the summary comment.

## 8. Post evidence with /pr-evidence

Run /pr-evidence on the PR. When it stops on a missing tool or a failing journey test, say so in the report; the PR stays as opened.

Done when `gh pr view <pr> --comments` shows the Journeys comment, or /pr-evidence reported why it posted none.

## 9. Wait for the checks and fix what fails with /fixing-failed-checks

The review and the evidence took most of the checks' time, so wait now. Run /fixing-failed-checks on the PR with at most two rounds of fixes, and at most 45 minutes of waiting in all, none when the session has already run more than 60 minutes, because the pickup run's Claude step stops at 105 (the wait runs in the foreground: `timeout`, never a background command). A fix that changes the code is pushed, so it needs no new review round; what it fixed goes into a short comment on the PR.

When the checks stay red or the time runs out, leave the PR open, don't hand the issue back and don't label it: the repair workflow (`docs/agents/repair-checks.md`) takes over. Name each red check and why it was not fixed in the report.

Done when every check is green, or the report names the red checks and why they were not fixed.

## 10. Report

Give the user the PR link, and the state of its checks. The skill ends here. Merging, approving and declining are theirs.
