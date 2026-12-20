# Agents pick up issues on GitHub-hosted runners

Enforced by: script (workflows)

Issues labelled `ready-for-agent` are implemented by a **pickup run**: a GitHub Actions workflow on a standard GitHub-hosted runner (`ubuntu-latest`) that runs `/implement-issue` through `anthropics/claude-code-action`, authenticated with the Claude Pro/Max subscription (`CLAUDE_CODE_OAUTH_TOKEN`), and opens the PR as the Write-access bot. The runner VM is the sandbox; standard runners are free and unlimited on a public repo, and a serial run takes 1 of the 20 concurrent-job slots, so deploys and checks are unaffected. How it works: [`agents/pickup-run.md`](../agents/pickup-run.md).

## Considered options

- **Sandcastle or a self-hosted runner on the Raspberry Pi**: rejected. It is one more service to maintain, it would run agent code on the same box as production, and the Pi is already short of memory (#93).
- **Render Workflows**: rejected. It only pays off for parallel batch runs, and pickup runs are serial by design.
- **Claude Code cloud sessions**: rejected. They author PRs as the GitHub account connected to claude.ai, which is marcinparda, and GitHub won't let marcinparda approve their own PR, so the master ruleset's approval could never be given.

## Consequences

- Free only while the repo stays public and the job stays on standard runners. Making the repo private, or moving to a larger runner, turns every pickup run into billed minutes.
- Pickup runs share the Claude subscription's usage limit with local sessions. A run that hits the limit fails, releases its issue (the bot is unassigned, `ready-for-agent` stays) and stops the chain; the scheduled sweep every 3 hours restarts the queue once the limit resets.
- The bot's `PICKUP_RUN_PAT` is in Claude's environment during a run, and Claude runs without permission prompts. A prompt-injected run could push branches or edit issues as the bot. It can't reach `master` or merge: the ruleset requires marcinparda's approval. The PAT has `workflow` scope (#359), so a tricked run could also push a workflow, and GitHub runs a same-repo branch's workflows with the repo-level Actions secrets without asking. Beyond the PAT and `CLAUDE_CODE_OAUTH_TOKEN` (below), such a workflow could also read `CI_BOT_PAT` (a second bot token, with the same reach as this one: branches and PRs, never `master`) and the `LANGFUSE_*` keys (the tracing backend). The deploy and production secrets live in the `production` environment, which only the `master` branch may use ([where the secrets live](../deployment/GITHUB_SECRETS.md)), so a branch workflow that asks for it is refused. No trigger gets around that: `workflow_run` and `pull_request_target` run the workflow file from `master`, and `workflow_dispatch` on a branch is refused by the environment. The worst case is bad PRs to decline and bot tokens to rotate. Until #258 moved the deploy secrets, the PAT had no `workflow` scope and the run handed workflow changes back as `ready-for-human`. What the job itself holds (the PAT and `CLAUDE_CODE_OAUTH_TOKEN`) is exposed to a tricked run either way.
