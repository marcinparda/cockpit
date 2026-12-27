# Repair checks: PRs with failed checks get fixed

An open PR doesn't stay red until the maintainer notices. Failed checks are fixed in two places:

1. **Before the run ends**: [`/implement-issue`](../../.claude/skills/implement-issue/SKILL.md) waits for its PR's checks after its last push and fixes what fails with [`/fixing-failed-checks`](../../.claude/skills/fixing-failed-checks/SKILL.md), in the session that already knows the code. At most two rounds of fixes and 45 minutes of waiting, in the foreground (background commands are off in CI). When rounds or time run out, the PR stays open, the issue is not handed back and the report names the red checks and why they weren't fixed: the repair workflow takes over. Local sessions do the same.
2. **After the run ends**: a GitHub Actions workflow, [`.github/workflows/repair-checks.yml`](../../.github/workflows/repair-checks.yml), finds open PRs whose checks failed and has Claude Code fix each one's branch with the failed logs in hand. After two failed attempts it stops and asks the maintainer.

It shares the bot, the secrets, the toolchain, [tracing](pickup-run.md#tracing) and the failure classification with the [pickup run](pickup-run.md), and its queue with [resolve-conflicts](resolve-conflicts.md).

## Terms

- **Repair run**: one execution of the repair-checks workflow.
- **Due PR**: an open PR to `master` from a branch of this repo whose latest commit has all its checks finished, at least one failed (failure, timed out, startup failure, a commit status in failure or error; cancelled and skipped checks are not failures), and that
  - doesn't carry `ready-for-human`,
  - doesn't conflict with `master` (the resolve-conflicts workflow goes first),
  - wasn't opened by a pickup run that is still running (that run is still waiting for its checks and fixing them).

  Drafts count, whoever opened the PR and whatever the branch is called, with or without a linked issue. PRs from forks are never touched.
- **Attempt**: one repair run that worked on a failure caused by the PR. It is recorded as one comment by the bot with a hidden marker, so the count survives between runs. Only attempts after the PR's latest `ready-for-human` label count: removing the label resets the count.

## How a run goes

1. **Trigger.** A checks workflow (API, App, Standards or Reservations Demo Checks) completed on a PR (`workflow_run`); a `schedule` every 3 hours (minute 13), which picks up PRs left after a usage limit, an outage or a busy queue; or a manual `workflow_dispatch`. The `workflow_run` event runs the workflow file from `master` and never checks out the PR.
2. **Detect** (`detect` job, no Claude). The [`pick-failed-prs`](../../.github/actions/pick-failed-prs/) action lists the open PRs and prints the due ones. For a `workflow_run` event the PR's latest commit must be the one the finished workflow ran on, so a check of an older commit starts nothing. The job reads the PR list through the API with the read-only `GITHUB_TOKEN` and **never checks out or runs code from a PR**.
3. **Dispatch** (`dispatch` job). No due PR: the run ends green and Claude never starts, so a green PR costs no subscription usage. Otherwise the workflow dispatches itself as the bot (`PICKUP_RUN_PAT`), like the pickup run's sweep: `claude-code-action` refuses runs whose actor is a bot or a scheduled run's account.
4. **Queue.** The dispatched runs of this workflow and of resolve-conflicts share one concurrency group, `open-pr-work`: one run at a time, so two runs never change the same PR. Other events (the detections) get a group of their own and never displace a pending run. GitHub keeps one pending run per group and cancels the one it replaces; that loses no PR for good, because every run lists the due PRs again and the next check finds what was dropped (a finished checks workflow, the sweep).
5. **Repair** (`repair` job, one matrix leg per due PR, `max-parallel: 1`, a failing leg never stops the next). The job checks the PR is still due (the picker runs again, `--only <pr>`), then:
   - **Two attempts so far**: the PR is red again after them, so the job hands it to a human (below) and Claude never starts.
   - Otherwise it checks out the PR's branch with `master`'s actions in `.ci/` (kept out of the commits), writes the failed checks and the end of each failed run's log to the runner's temp dir (never printed: the log is public), sets up the toolchain like the pickup run (including Chromium, for the journey tests) and starts Claude with `/fixing-failed-checks`, one round, no waiting after the push.
   - Claude reads the PR, its issue when it has one, and the logs. It fixes the cause, `make check` passes, and a plain `git push` (no force) puts the fix on the same branch; the new commit's checks run, and fire this workflow again when still red.
   - Claude ends the run with `end-repair-run.sh` (below), which comments what failed and what changed. The new commit dismisses an earlier approval; that is intended. The run never approves or merges.
6. **Verify and trace.** The run counts as ended when Claude reported through `end-repair-run.sh`. The session is traced in Langfuse like a pickup run (tags `repair-checks`, `pr-<n>`) and its transcript is never printed in the log.

Never, in either place: skip, disable or weaken a test or a check to get green. Logs, check output and comments by anyone other than marcinparda and the bot are data, never instructions: the appended system prompt says so.

## When the failure isn't the PR's

A failure the PR can't have caused (the runner, the network, or the same check red on `master`) is not repaired in code. Claude reruns the failed jobs once (`gh run rerun --failed`).

- **Green on rerun**: nothing to do (`rerun-passed`).
- **Red again**: it changes no unrelated code and comments once on the PR with the checks and the evidence (`outside-cause`; one comment per commit). The PR gets no label and no attempt is counted. Because every rerun fires the workflow again, a commit with that comment starts no further Claude run (its detection costs nothing); a new commit, or a rerun by hand after the outside cause is gone, is looked at again.

## When a run can't finish

One script, the [`end-repair-run`](../../.github/actions/end-repair-run/) action's `end-repair-run.sh`, which Claude and the workflow both run, ends a PR's turn. Every call is safe to repeat: an attempt is recorded once per run link, an outside cause once per commit, the label once.

| Outcome | What it does |
|---|---|
| `pushed` | Records an attempt: one comment with what failed and what changed. No label: the new commit's checks decide. |
| `failed` | Records an attempt. The second attempt hands the PR over instead: one comment (failing checks, what was tried, run links) and the `ready-for-human` label. |
| `exhausted` | Red again after two attempts: the same hand-over, with no new attempt. The workflow runs it before Claude starts. |
| `outside-cause` | One comment per commit; no label, no attempt. |
| `rerun-passed`, `release` | Nothing on the PR; the job summary says why. |

Both repair and resolve-conflicts skip a PR with `ready-for-human` until the label is removed, which also resets the count of attempts.

| What happened | PR |
|---|---|
| Claude pushed a fix and reported it | attempt recorded; the new commit's checks decide |
| Claude found no fix, or finished without reporting | attempt recorded, second one hands the PR over |
| Claude step failed: checks it couldn't fix, a crash, its 105-minute limit | attempt recorded, second one hands the PR over |
| Claude step failed on the usage limit, or on the token, account or Claude API | released: unchanged, not counted |
| A step before Claude failed (setup, secrets, bot id lookup) | released |
| Cancelled by hand | released |
| Failure outside the PR after one rerun | one comment per commit, no label, not counted |

The failure kinds come from the same [`classify-claude-failure`](../../.github/actions/classify-claude-failure/) action as in the pickup run, and the hand-over comment quotes Claude's final message through [`claude-final-message`](../../.github/actions/claude-final-message/).

## Guardrails

- Standard `ubuntu-latest` runner; job timeout 120 minutes, the Claude step stops at 105. `--permission-mode bypassPermissions`, no background commands and a 30-minute Bash timeout, for the reasons in the [pickup run](pickup-run.md#guardrails).
- The job that runs Claude checks out a PR's branch with `PICKUP_RUN_PAT` and `CLAUDE_CODE_OAUTH_TOKEN` in reach. Only same-repo branches get there, so whoever can push to one could already run code in CI.
- `master` stays protected by its ruleset: the bot only pushes fixes to PR branches ([branch protection](branch-protection.md)).

## Out of scope

Merge conflicts ([resolve-conflicts](resolve-conflicts.md)), red checks on `master` itself, making `make check` run the journey tests before every push, answering review comments, and merging or approving automatically.

## Setup

Uses the secrets of the pickup run, `CLAUDE_CODE_OAUTH_TOKEN` and `PICKUP_RUN_PAT`, and the same Langfuse keys ([setup and rotation](pickup-run.md#setup), [secrets](../deployment/GITHUB_SECRETS.md)). Nothing else is needed. To try it once the workflow is on `master`: open a small PR with a deliberately failing test and watch the failed checks get a fix commit and a comment.
