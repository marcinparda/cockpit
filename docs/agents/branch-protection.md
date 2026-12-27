# Branch protection: nothing reaches master without marcinparda's approval

`master` is the default branch and every push to it deploys (`api-deploy.yml`, `app-deploy.yml`). A repository ruleset guards it. The source of truth is [`.github/rulesets/master.json`](../../.github/rulesets/master.json), applied with `gh api` (see [Setup](#setup)).

## The rule

- **No direct pushes.** Every change to `master` lands through a pull request. Force pushes and branch deletion are blocked.
- **marcinparda approves.** A PR needs 1 approving review from a code owner. [`.github/CODEOWNERS`](../../.github/CODEOWNERS) makes `marcinparda` the owner of every file, so only marcinparda's approval counts. Opening a PR auto-requests that review.
- **New commits reset approval.** A push after the approval dismisses it, so the approved code is always the merged code. `require_last_push_approval` stays `false`: agent pushes go over SSH as marcinparda, and that rule would stop marcinparda from approving them.
- **Checks are green.** `API Checks result`, `App Checks result` and `Standards checks` must pass. The first two are the gate jobs described in [CI/CD](../deployment/CICD.md); `Standards checks` is the job of `standards-checks.yml`, which runs on every PR.
- **Bypass is PR-only and admin-only.** The repository admin role (`marcinparda`) may merge a PR without meeting the rules ("bypass rules" on the merge button). The ruleset still rejects the admin's direct pushes.

## Who opens PRs

GitHub won't let a PR's author approve it. So agents work under a separate **bot account** (a machine user with Write access, not Admin):

| Actor | Git pushes (SSH) | `gh` (PRs, comments, labels) | Can approve | Can merge |
|---|---|---|---|---|
| Agent session | as marcinparda, branches only | as the bot (`GH_TOKEN`) | no: not a code owner | only once marcinparda has approved |
| marcinparda | yes, branches only | as marcinparda | yes, on PRs marcinparda didn't author | yes, plus PR-only bypass |
| Type-drift workflow | as the bot (`CI_BOT_PAT`), `chore/update-api-types` only | as the bot (`CI_BOT_PAT`) | no | no |
| [Pickup run](pickup-run.md) | as the bot (`PICKUP_RUN_PAT`), branches only | as the bot (`PICKUP_RUN_PAT`) | no | no |
| [Resolve-conflicts run](resolve-conflicts.md) | as the bot (`PICKUP_RUN_PAT`), merge commits onto open PR branches only, never forced | as the bot (`PICKUP_RUN_PAT`) | no | no |
| [Repair-checks run](repair-checks.md) | as the bot (`PICKUP_RUN_PAT`), fix commits onto open PR branches only, never forced | as the bot (`PICKUP_RUN_PAT`) | no | no |

The bot authors the PRs, so marcinparda can approve them. The bot has no admin role, so it can't bypass the ruleset. Its approval never counts, because it isn't a code owner.

Agent flow: the agent opens the PR as the bot → GitHub requests marcinparda's review → marcinparda approves → marcinparda (or the agent) merges → deploy runs. A draft PR (see [`/implement-issue`](../../.claude/skills/implement-issue/SKILL.md)) requests the review only once it is marked ready for review.

PRs marcinparda opens have no second approver. marcinparda merges those with the admin bypass, and the bypass click is the sign-off.

## Setup

Done once, by marcinparda, from a terminal logged in as marcinparda. Steps 1–5 can happen in any order. Step 6 needs `.github/CODEOWNERS` and both gate jobs already on `master`; without them, every PR is blocked.

1. **Create the bot account.** Sign up a new GitHub user (e.g. `marcinparda-bot`) with a separate email (a `+bot` Gmail alias works). GitHub allows one free machine account per person.
2. **Invite it with Write access:**
   ```bash
   gh api --method PUT repos/marcinparda/cockpit/collaborators/<bot-login> -f permission=push
   ```
   Sign in as the bot and accept the invite (github.com/marcinparda/cockpit/invitations).
3. **Create the bot's token.** As the bot: Settings → Developer settings → Personal access tokens → **Tokens (classic)**, scopes `repo` and `read:org`, with an expiry. Fine-grained tokens can't reach a repo owned by another personal account, so it has to be a classic token.
4. **Give agent sessions the token.** Local Claude Code reads `env` from `.claude/settings.local.json`, which is gitignored:
   ```json
   { "env": { "GH_TOKEN": "<bot token>" } }
   ```
   `gh` prefers `GH_TOKEN` over its stored login, so only agent sessions act as the bot. Your own terminal stays `marcinparda`. Check it from inside a session: `gh api user --jq .login` prints the bot's login.

   Cloud sessions (claude.ai/code, the Claude app on a phone) work differently: `GH_TOKEN` doesn't help there. All GitHub traffic goes through Anthropic's proxy with the GitHub account connected to your claude.ai account. `gh pr` / `gh issue` get a 403 even when you set `GH_TOKEN` ([cloud environments](https://code.claude.com/docs/en/claude-code-on-the-web)). So PRs from cloud sessions are authored by whoever is connected, which today is marcinparda. You merge those with the PR-only bypass, like your own PRs.
5. **Give the type-drift workflow its own token.** As the bot, create the `CI_BOT_PAT` classic token described in [`GITHUB_SECRETS.md`](../deployment/GITHUB_SECRETS.md). Write collaborators can't manage Actions secrets, so marcinparda stores it:
   ```bash
   gh secret set CI_BOT_PAT --repo marcinparda/cockpit
   ```
6. **Apply the ruleset:**
   ```bash
   gh api --method POST repos/marcinparda/cockpit/rulesets --input .github/rulesets/master.json
   ```
   To change it later, edit the JSON and `PUT` it to the same ruleset:
   ```bash
   gh api repos/marcinparda/cockpit/rulesets --jq '.[] | "\(.id) \(.name)"'
   gh api --method PUT repos/marcinparda/cockpit/rulesets/<id> --input .github/rulesets/master.json
   ```

## Verify

- Rules active: `gh api repos/marcinparda/cockpit/rules/branches/master --jq '.[].type'` lists `deletion`, `non_fast_forward`, `pull_request`, `required_status_checks`.
- Direct push rejected: `git commit --allow-empty -m "test: ruleset" && git push origin HEAD:master` fails with `GH013: Repository rule violations`. Undo the local commit with `git reset --hard HEAD~1`.
- Agent flow: a PR an agent opens shows the bot as author, your review as requested, and the `... Checks result` and `Standards checks` checks. Merge is blocked until you approve.
- Type-drift flow: `gh workflow run app-scheduled-type-check.yml -f force-update=true`. The PR on `chore/update-api-types` shows the bot as author, and `API Checks result` and `App Checks result` report on it. Each later daily push dismisses your approval and re-runs them.

## Known gaps

- **`@me` means the bot in agent sessions.** `gh issue edit --add-assignee @me` (wayfinder claim) assigns the bot, not marcinparda.
- **The guard is the token, not the machine.** An agent session still runs on a machine where `gh` is logged in as marcinparda. A session that unsets `GH_TOKEN` gets admin rights back, including the PR bypass. This rule guards against accidental merges, not against a hostile agent.
