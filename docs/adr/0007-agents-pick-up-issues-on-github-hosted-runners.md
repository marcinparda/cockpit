# Agents pick up issues on GitHub-hosted runners

Issues labelled `ready-for-agent` are implemented by a **pickup run**: a GitHub Actions workflow on a standard GitHub-hosted runner (`ubuntu-latest`) that runs `/implement-issue` through `anthropics/claude-code-action`, authenticated with the Claude Pro/Max subscription (`CLAUDE_CODE_OAUTH_TOKEN`), and opens the PR as the Write-access bot. The runner VM is the sandbox; standard runners are free and unlimited on a public repo, and a serial run takes 1 of the 20 concurrent-job slots, so deploys and checks are unaffected. How it works: [`agents/pickup-run.md`](../agents/pickup-run.md).

## Considered options

- **Sandcastle or a self-hosted runner on the Raspberry Pi**: rejected. It is one more service to maintain, it would run agent code on the same box as production, and the Pi is already short of memory (#93).
- **Render Workflows**: rejected. It only pays off for parallel batch runs, and pickup runs are serial by design.
- **Claude Code cloud sessions**: rejected. They author PRs as the GitHub account connected to claude.ai, which is marcinparda, and GitHub won't let marcinparda approve their own PR, so the master ruleset's approval could never be given.

## Consequences

- Free only while the repo stays public and the job stays on standard runners. Making the repo private, or moving to a larger runner, turns every pickup run into billed minutes.
- Pickup runs share the Claude subscription's usage limit with local sessions. A run that hits the limit fails and hands its issue back, and the chain of runs stops until the next label event.
- The bot's `PICKUP_RUN_PAT` is in Claude's environment during a run, and Claude runs without permission prompts. A prompt-injected run could push branches or edit issues as the bot. It can't reach `master` or merge: the ruleset requires marcinparda's approval. But it could push a branch that adds or changes a workflow, and GitHub runs a same-repo branch's workflows with the repo's Actions secrets without any approval. Today every secret is a repo-level secret, deploy and production ones included, so that path is open. Moving the deploy secrets into a GitHub environment with required reviewers would close it for them; the other repo secrets (`CI_BOT_PAT`, `CLAUDE_CODE_OAUTH_TOKEN`, `PICKUP_RUN_PAT` itself) would stay reachable.
