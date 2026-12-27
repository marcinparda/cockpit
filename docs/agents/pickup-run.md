# Pickup run: agents start on ready-for-agent issues by themselves

Labelling an issue `ready-for-agent` is enough to get it implemented: a GitHub Actions workflow, [`.github/workflows/pickup-run.yml`](../../.github/workflows/pickup-run.yml), picks it up, runs [`/implement-issue`](../../.claude/skills/implement-issue/SKILL.md) on it with Claude Code and opens the PR as the bot. Work can start from a phone by labelling an issue. Why it runs on GitHub-hosted runners: [ADR 0007](../adr/0007-agents-pick-up-issues-on-github-hosted-runners.md).

## Terms

These are dev-workflow terms, used only here and in the workflow. They are not domain terms, so they are not in `CONTEXT.md`, whose **Agent** means an MCP client.

- **Pickup run**: one execution of the pickup workflow.
- **Pickable issue**: open, labelled `ready-for-agent`, unassigned, with no open native `blocked_by` dependency and no open issue or PR on a `Blocked by` line of its body (`Blocked by: #12`, or a `## Blocked by` / `**Blocked by:**` heading with a bullet list under it). An issue labelled `spec` is pickable only when none of its tickets is open (the open issues whose `## Parent` section links it, or its unfinished native sub-issues): a spec split into tickets is built from them, even when it still carries `ready-for-agent`.
- **Blocked issue**: an issue that keeps `ready-for-agent` but is not pickable because of an open blocker. A run that stops only because other open work changes the same code sets the issue aside this way instead of handing it back ([below](#when-a-run-cant-finish)).

## How a run goes

1. **Trigger.** An `issues: labeled` event with `ready-for-agent`, an `issues: closed` event (closing an issue can unblock issues that list it on a `Blocked by` line), a manual `workflow_dispatch` (Actions tab, or `gh workflow run pickup-run.yml`), or the **sweep**. The sweep is a `schedule` event every 3 hours (minute 23) that restarts the queue after anything stopped it: the usage limit reset, a setup failure fixed, a merge that unblocked issues. It doesn't run Claude: its own small `sweep` job runs the pick and, when an issue is pickable, dispatches the workflow as the bot, like the chain step. So every pickup run starts as a dispatch or an issue event, and nothing pickable costs no subscription usage. The `sweep` job holds no Claude token and stays outside the queue; its dispatch waits behind a running pickup run. A label or close event counts only when marcinparda or the bot sent it; who opened the issue doesn't matter, because the label is marcinparda's approval of it. Read an issue someone else opened before labelling it: its body becomes Claude's spec. The `gate` job checks the labeller, so an event that doesn't count never enters the pickup queue. The bot login lives once, in the workflow's `BOT_LOGIN`.
2. **Queue.** One pickup run at a time (concurrency group `pickup-run`, nothing cancelled while running). GitHub keeps only one *pending* run and cancels the one it replaces. That loses nothing: a run doesn't necessarily work on the issue that triggered it, it sweeps for the **oldest pickable issue**.
3. **Pick (mechanical).** The [`pick-issue`](../../.github/actions/pick-issue/) action lists the open issues and its script `pick_issue.py` chooses one. None pickable: the run ends green without starting Claude, so it uses no subscription usage.
4. **Claim.** The bot is assigned to the issue. `ready-for-agent` stays; the PR's `Closes #n` closes the issue on merge. An assigned issue is not pickable, so no later run takes it again.
5. **Toolchain.** Python 3.12 with Poetry and Node 20 with npm are installed (the Poetry virtualenv and the npm cache are cached), Playwright's Chromium is installed whichever issue was picked (parda-me's Mermaid rendering test needs it, and the pick happens before any diff exists to ask which projects are affected), and the git hooks enabled, so the format-on-edit hook and the pre-push `make check` gate behave as locally. The gate's gitleaks and editorconfig-checker come from the [`setup-standards-tools`](../../.github/actions/setup-standards-tools/) action, shared with the Standards Checks workflow. PR evidence also needs ffmpeg and `gh` ≥ 2.99 ([ADR 0008](../adr/0008-pr-media-via-user-attachments.md)): ffmpeg is installed with apt when the image lacks it, and the image's own `gh` is only checked, failing the step if it is older. Both versions are printed in the step's log. No Postgres or Redis.
6. **Execute.** [`anthropics/claude-code-action`](https://github.com/anthropics/claude-code-action) runs the prompt `/implement-issue <n>`, the same skill as in a local session, branch naming included. The skill's first step is the **judgement** half of the pickup check (its related-work check), so local runs get it too. Rules that apply only in CI (whose comments count as instructions, what never to do, how to hand an issue back) are in the workflow's appended system prompt, not in the skill.
7. **Verify.** The run checks that the issue now has an open PR by the bot (branch `<prefix>/<n>-…`) opened during this run, or was handed back, or was set aside (still `ready-for-agent`, unassigned, waiting on an open blocker). A draft an earlier run left open doesn't count. It checks after a failed Claude step too, because /implement-issue opens the PR before its last steps. Neither: the run fails.
8. **Checks.** After the PR, the review and the evidence, `/implement-issue` waits for the PR's checks and fixes what fails ([`/fixing-failed-checks`](../../.claude/skills/fixing-failed-checks/SKILL.md): two rounds, 45 minutes of waiting). Checks still red at the end leave the PR open and the issue as it is; the [repair-checks run](repair-checks.md) takes over, and it skips the PR while this pickup run is still running.
9. **Chain.** The pick runs again; if another issue is pickable, the workflow dispatches itself. It chains after a success and after any failure the issue's own work caused, so one hard issue doesn't block unrelated ones (the run stays red). It stops after a failure outside the issue (usage limit, the Claude token or API, setup) or a manual cancel ([table](#when-a-run-cant-finish)); the next sweep, label or close event restarts it. There is no run cap.

## Tracing

Every run's Claude Code session goes to Langfuse, like local sessions do. A step after the Claude step, the [`langfuse-trace`](../../.github/actions/langfuse-trace/) action, runs whether Claude succeeded or failed:

- **What it sends:** `send_transcripts.py` feeds the session transcript (`~/.claude/projects/*/<session id>.jsonl` on the runner) to `langfuse_hook.py`. That is the same script local sessions run as a Stop hook ([setup](../projects/langfuse/README.md#claude-code-langfuse-stop-hook)). When no transcript exists, it uses `claude-code-action`'s execution file instead, with `/implement-issue <n>` as the user message.
- **How it looks in Langfuse:** one trace per turn, `Claude Code - Turn N`, tagged `claude-code`, `pickup-run` and `issue-<n>`, grouped by the session's ID.
- **Masking:** the script masks sensitive tool content and PII before export, the same as local sessions ([masking](../projects/langfuse/README.md#masking)).
- **Logs:** the step prints counts only, never content, because the log is public.
- **Never blocks the run:** it never fails the run (`continue-on-error`). Without the Langfuse keys it skips with a notice.

The keys are the `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_HOST` repo secrets. Only this step gets the two keys, after Claude has finished. `LANGFUSE_HOST` is shared with the API deploy ([secrets](../deployment/GITHUB_SECRETS.md)).

## When a run can't finish

One script, the [`hand-back`](../../.github/actions/hand-back/) action's `hand-back.sh`, which Claude and the workflow both run, ends an issue's turn in one of three ways:

- **Hand back**: a comment starting `> *This was generated by AI during a pickup run.*` with the reason and a link to the Actions run, the bot unassigned, and `ready-for-agent` swapped for `needs-triage` or `needs-info`. Deal with it (below), then label it `ready-for-agent` again to retry. When the issue was already handed back, the script sees the pickup label is gone and does nothing, so the issue never gets two comments.
- **Set aside** (`blocked` in place of the label, with `--blocker <issue>` or `--blocker-pr <pr>`): for an issue that only waits for other open work. The script records the blocker (a native `blocked_by` dependency on the issue the overlapping PR closes, or on the in-progress issue itself; for a PR that closes no issue, a `Blocked by: #<pr>` line at the end of the issue's body), keeps `ready-for-agent`, unassigns the bot and comments with the blocker, the reason, the handoff and the run link. The pick skips the issue while the blocker is open and takes it again once it closes, with no relabelling; a PR closed without merging leaves its issue open, so that issue keeps blocking. When the blocker can't be recorded, the script hands the issue back as `needs-triage` instead, with that failure in the reason, so an issue never stays pickable without a blocker. The run ends green like a hand-back: the verify step accepts it, and no later step hands the issue back again.
- **Release** (`release` in place of the label): only the bot is unassigned; `ready-for-agent` stays, so a later run retries the issue. No comment, so retries during a long usage-limit window don't spam the issue; the run's job summary says it was released and why. Releasing an issue the bot no longer holds does nothing.

When Claude hands the issue back itself, it first writes a **handoff**: what it tried, where it stopped and how the next run should continue. The pickup prompt has it follow [`.claude/skills/handoff/SKILL.md`](../../.claude/skills/handoff/SKILL.md) (read as a file, not invoked) and save the note to `$RUNNER_TEMP/handoff.md`, leaving out what the issue, branch or PR already show. It passes the file to `hand-back.sh` with `--body-file`, and the comment carries it under a `## Handoff` heading below the reason. The script still writes the disclaimer, the reason and the run link itself. When the file is missing or blank, the hand-back still goes through and the comment says _No handoff was written._ The next `/implement-issue` run reads it with the issue's comments. The workflow's own hand-backs (crash, timeout, cancel) and releases carry no handoff, since Claude is no longer running.

Claude hands the issue back itself, and the run ends green, when:

- **Only other open work is in the way** (the related-work check found an overlap and nothing else): set aside with `blocked`. No relabelling, no triage; the issue is picked again when the blocker closes.
- **It can't proceed** for any other reason (the related-work check found a conflict with the parent or a linked ticket, or the issue is a spec with open tickets): `needs-triage`. Re-triage it.
- **The spec leaves a decision open** that grilling should have settled: `needs-info`, with the concrete question in the comment. Answer it on the issue. A choice the standards or the spec's test seams already settle (naming, file placement, test layout) is not open, so Claude makes it.

Otherwise the workflow's `Decide how the run ends` step picks the ending from which step failed, and its `Hand the issue back or release it` step carries it out:

| What happened | Issue | Chain |
|---|---|---|
| PR opened, or Claude handed the issue back or set it aside (also when the Claude step failed after that) | as above | continues, unless that failure was outside the issue (the next two rows) |
| Claude finished, but neither (also a session that ended while a background command was still running: [Guardrails](#guardrails)) | handed back, `needs-triage` | continues |
| Claude step failed: tests it couldn't fix, a crash, its 105-minute limit | handed back, `needs-triage` | continues |
| Claude step failed on the Claude usage limit | released | stops |
| Claude step failed on the token, the account or the Claude API (an expired or revoked `CLAUDE_CODE_OAUTH_TOKEN`, an outage) | released | stops |
| A step before Claude failed (toolchain setup, the bot id lookup) | released | stops |
| Cancelled by hand (or the 120-minute job limit) | handed back, `needs-triage` | stops |

Those two are told apart by the [`classify-claude-failure`](../../.github/actions/classify-claude-failure/) action, since `claude-code-action` only reports success or failure. It reads the action's `execution_file` (the session's SDK messages) and looks only at how the session ended: `usage-limit` when the final result is a usage-limit error ("You've hit your limit · resets …"), `auth-or-api` when the session ended on an SDK error no issue can cause (`authentication_failed`, `server_error`, …; the exact lists are in the script), and `other` for anything else, a missing file included. It prints only that word, never the file: the log is public. A failure with no execution file, such as `claude-code-action` failing before the session starts, counts as `other`.

When the workflow hands the issue back because Claude finished without a PR or a hand-back, or because the Claude step failed, the comment also quotes **Claude's final message**: the last `result` text in the `execution_file`, cut to 3000 characters. The [`claude-final-message`](../../.github/actions/claude-final-message/) action reads it. That message usually says why Claude stopped. For example, the related-work check finds an overlapping PR, but Claude ends its turn without running `hand-back.sh`. That is the most likely cause of run [48916206540](https://github.com/marcinparda/cockpit/actions/runs/48916206540) for #161, which stopped during step 1 of `/implement-issue`, two minutes after the bot opened PR #316 in the same habits libs. It can also show that a session ended early while it waited for something. The message goes only into the issue comment, never into the log. The comment has no final message when Claude left none. The full session is in the run's [trace](#tracing).

A failure before the claim (a missing secret, checkout, the pick) leaves no issue to hand back; the run is red and the chain stops. A draft PR already opened stays open.

## Guardrails

- Standard `ubuntu-latest` runner, never a larger one (larger runners are billed even on public repos). Job timeout 120 minutes; the Claude step stops at 105 so the hand-back step still has time. No `--max-turns`.
- Claude runs with `--permission-mode bypassPermissions`: nobody is there to answer a permission prompt, and the runner VM is the sandbox. The job holds no deploy or production secrets, only the two in [Setup](#setup) plus the Langfuse keys, which only the [tracing](#tracing) step after Claude receives.
- No background shell commands, and a 30-minute Bash timeout. `claude-code-action` stops reading the session at its first `result` message. When a turn ends while a background command is still running, Claude Code waits for the command and then gives Claude one more turn ([headless docs](https://code.claude.com/docs/en/headless.md)). The action never reads that turn, so the run ends green with no PR or hand-back. That is the most likely cause of run [48262680363](https://github.com/marcinparda/cockpit/actions/runs/48262680363), which ended that way after reaching the journey tests; it ran before [tracing](#tracing), so the next such run's trace will confirm it or not. The Claude step therefore sets `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`. This removes `run_in_background`, and a command that times out stops instead of moving to the background. It also sets `BASH_DEFAULT_TIMEOUT_MS` and `BASH_MAX_TIMEOUT_MS` to 30 minutes (default 2 and 10), so `make check` and an E2E run like `make app-e2e APP=store` finish in one foreground call ([env vars](https://code.claude.com/docs/en/env-vars.md)).
- `show_full_output` is off: Actions logs on a public repo are public.
- `master` stays protected by its ruleset: the bot can't push to it, its approval doesn't count, and it can't merge without marcinparda's approval ([branch protection](branch-protection.md)).

## Setup

Done once, by marcinparda (Write collaborators can't manage Actions secrets). What each secret is and what breaks without it: [`GITHUB_SECRETS.md`](../deployment/GITHUB_SECRETS.md).

1. **`CLAUDE_CODE_OAUTH_TOKEN`**: in a terminal logged in to the Claude Pro/Max subscription, run `claude setup-token` and store the printed token:
   ```bash
   gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo marcinparda/cockpit
   ```
2. **`PICKUP_RUN_PAT`**: signed in as the bot, Settings → Developer settings → Personal access tokens → **Tokens (classic)**, with the scopes and expiry `GITHUB_SECRETS.md` lists. Store it:
   ```bash
   gh secret set PICKUP_RUN_PAT --repo marcinparda/cockpit
   ```
3. **Try it** (after the workflow is on `master`: `issues` events only run workflows from the default branch). Label a small issue `ready-for-agent` and watch the run in the Actions tab: the issue gets the bot as assignee, then a PR by the bot with `Closes #n` and both required checks.

## Rotating secrets

Repeat the setup step for the secret and `gh secret set` the new value; the next run uses it. Then revoke the old one: the old PAT in the bot's token settings, or the old OAuth token from the Claude account it was created for.
