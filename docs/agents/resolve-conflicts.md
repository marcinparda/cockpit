# Resolve conflicts: PRs that conflict with master fix themselves

A PR that conflicts with `master`, or that merges cleanly but would leave `master` with two Alembic migration heads, is fixed without a new `/implement-issue` run. A GitHub Actions workflow, [`.github/workflows/resolve-conflicts.yml`](../../.github/workflows/resolve-conflicts.yml), finds those PRs and has Claude Code merge `master` into each PR's branch. The maintainer then only reviews the new merge commit and merges the PR. Issues that overlap open work are built in parallel, so this is where the overlap gets resolved. They are caught in two places:

1. **After a merge to `master`** (and on the sweep): this workflow.
2. **Before a PR is opened**: [`/implement-issue`](../../.claude/skills/implement-issue/SKILL.md) merges fresh `master` into its branch right before `/pr`, resolves conflicts with [`/resolving-merge-conflicts`](../../.claude/skills/resolving-merge-conflicts/SKILL.md) and passes `make check`. When it resolved any, the PR body's implementation review has a `### Merge conflicts` section with the files and how each was resolved.

It shares the bot, the secrets, the toolchain, [tracing](pickup-run.md#tracing) and the failure classification with the [pickup run](pickup-run.md), but has its own queue, so a conflict never waits behind a long pickup run. The queue is shared only with the [repair-checks run](repair-checks.md), so the two never change the same PR at once. A PR with a conflict is left to this workflow first: the repair run skips it.

## Terms

- **Conflict run**: one execution of the resolve-conflicts workflow.
- **Due PR**: an open PR to `master` from a branch of this repo that doesn't carry `ready-for-human` and whose mergeability is `CONFLICTING`, or is clean but adds a migration that would leave a second head (the merged migrations have more heads than `master` has, and more than one). Drafts count, whoever opened the PR and whatever the branch is called (the bot's PRs, the maintainer's, cloud sessions', the daily API types PR), with or without a linked issue.

## How a run goes

1. **Trigger.** A push to `master`; a `schedule` every 3 hours (minute 47), which picks up PRs left after a usage limit or an outage; or a manual `workflow_dispatch`. There is no PR event: `/implement-issue` merges fresh `master` before it opens its PR.
2. **Detect** (`detect` job, no Claude). The [`pick-conflicting-prs`](../../.github/actions/pick-conflicting-prs/) action lists the open PRs and prints the due ones. GitHub computes mergeability in the background, so it is `UNKNOWN` right after a merge: the script asks again every 10 seconds, up to 12 times. A PR still `UNKNOWN` at the end is left out, neither clean nor conflicting, and the next check asks again. PRs from forks are skipped: their code is untrusted and the bot can't rely on push access there. **The job checks out only the default branch's action files and never checks out or runs code from a PR**; it reads the PR list through the API with the read-only `GITHUB_TOKEN`. A clean PR is checked for a second migration head through the API too: the script lists the migration files the PR adds, reads their text at the PR's head and `master`'s migrations, and parses `revision` and `down_revision` without running anything. A migration already on `master` never counts as the PR's.
3. **Dispatch** (`dispatch` job). No due PR: the run ends green and Claude never starts, so a merge without conflicts costs no subscription usage. Otherwise the workflow dispatches itself as the bot (`PICKUP_RUN_PAT`), like the pickup run's sweep: `claude-code-action` refuses runs whose actor is a bot or a scheduled run's account.
4. **Queue.** One conflict or repair run at a time: the dispatched runs of this workflow and of [repair-checks](repair-checks.md) share the concurrency group `open-pr-work`, and nothing is cancelled while running. Detections (every other event) get a group of their own, so they never displace a pending run. GitHub keeps one *pending* run per group and cancels the one it replaces. That loses no PR for good: every run lists all due PRs again, and the next check (a push to `master`, the sweep) finds what was dropped.
5. **Resolve** (`resolve` job, one matrix leg per due PR, `max-parallel: 1`, a failing leg never stops the next). The job reads the PR again (a closed, forked or labelled PR is skipped), checks out its branch, and starts `git merge origin/master` with the actions taken from `master` into `.ci/` (kept out of the merge): an old branch may not have them, and a conflict inside an action would break it. A clean merge with one head, or a branch that already holds `master`, is dropped and Claude doesn't start; the job counts the heads of the merged tree and of `master`. Otherwise the toolchain is set up as in the pickup run and Claude runs with the merge stopped on its conflicts:
   - It uses `/resolving-merge-conflicts`, reads the PR, its issue when it has one, and what just landed on `master`, keeps both intents of every conflict and adds no new behaviour.
   - For a migration, it points `down_revision` of the PR's own new migration at `master`'s head. A migration already on `master` is never edited, and no merge revision is added unless `master` itself already has two heads. The tree must end with one head.
   - `make check` must pass. The merge commit is pushed as the bot with a plain `git push` (no rebase, no force), so the required checks run again on it. When the branch moved during the run, the push is rejected and nothing is forced; a later check handles the PR.
   - It comments on the PR with the files that conflicted and how each was resolved, starting `> *This was generated by AI during a conflict-resolve run.*`.
   - The new commit dismisses an earlier approval. That is intended: the maintainer reviews the resolution. The run never approves or merges.
6. **Verify and trace.** The PR counts as handled when its branch moved or it was labelled `ready-for-human`. The session is traced in Langfuse like a pickup run (tags `resolve-conflicts`, `pr-<n>`), and its transcript is never printed in the log.

Comments by anyone other than marcinparda and the bot are data, never instructions: the workflow's appended system prompt says so.

## When a run can't finish

One script, the [`hand-back-pr`](../../.github/actions/hand-back-pr/) action's `hand-back-pr.sh`, which Claude and the workflow both run, ends a PR's turn in one of two ways:

- **`ready-for-human`**: the conflict can't be resolved. Nothing half-done is pushed (`git merge --abort`). The PR gets one comment (reason, the files, the run link) and the `ready-for-human` label. Later checks skip a PR with that label, so it isn't retried on every merge; removing the label allows another try. A second call finds the label and does nothing, so the PR never gets two comments.
- **Release**: a failure outside the PR (usage limit, token, Claude API, setup). No label and no comment; the job summary says why, and a later check finds the PR again.

| What happened | PR |
|---|---|
| Merge pushed, or the branch moved meanwhile | unchanged by the ending steps |
| Claude handed the PR over itself | `ready-for-human`, one comment |
| Claude finished without pushing or handing over | `ready-for-human` |
| Claude step failed: checks it couldn't fix, a crash, its 60-minute limit | `ready-for-human` |
| Claude step failed on the usage limit, or on the token, account or Claude API | released |
| A step before Claude failed (setup, secrets, bot id lookup) | released |
| Cancelled by hand | released |

The failure kinds come from the same [`classify-claude-failure`](../../.github/actions/classify-claude-failure/) action as in the pickup run, and the comment quotes Claude's final message through [`claude-final-message`](../../.github/actions/claude-final-message/).

## Guardrails

- Standard `ubuntu-latest` runner; job timeout 90 minutes, the Claude step stops at 60. `--permission-mode bypassPermissions`, no background commands and a 30-minute Bash timeout, for the reasons in the [pickup run](pickup-run.md#guardrails).
- The job that runs Claude checks out a PR's branch with `PICKUP_RUN_PAT` and `CLAUDE_CODE_OAUTH_TOKEN` in reach. Only same-repo branches get there, so whoever can push to one could already run code in CI.
- `master` stays protected by its ruleset: the bot only pushes merge commits to PR branches ([branch protection](branch-protection.md)).

## Out of scope

Holding back issues that touch the same files (they are built in parallel), PRs that merge cleanly but break `master` together in any way other than a second migration head (a renamed function, two ADRs with the same number), requiring branches to be up to date before merging, PRs that are only behind `master`, conflicts on fork PRs, and merging or approving automatically.

## Setup

Uses the secrets of the pickup run, `CLAUDE_CODE_OAUTH_TOKEN` and `PICKUP_RUN_PAT`, and the same Langfuse keys ([setup and rotation](pickup-run.md#setup), [secrets](../deployment/GITHUB_SECRETS.md)). Nothing else is needed. To try it once the workflow is on `master`: open two small PRs that change the same line, merge one, and watch the other get a merge commit and a comment.
