# docs/agents/

Per-repo configuration for the Matt Pocock engineering skills (`mattpocock-skills` plugin). Written once by `/setup-matt-pocock-skills`; edit freely.

- [`issue-tracker.md`](issue-tracker.md) — work lives in GitHub Issues (`gh` CLI); how skills create, read, label, close issues; specs that close themselves; blocking an issue on other work.
- [`triage-labels.md`](triage-labels.md) — the five triage label strings and the `spec` label.
- [`domain.md`](domain.md) — how skills read `CONTEXT.md` and `docs/adr/`.
- [`branch-protection.md`](branch-protection.md) — the `master` ruleset: PR-only, marcinparda's approval, required checks, agents acting as a bot account; one-time GitHub setup.
- [`pickup-run.md`](pickup-run.md) — the pickup run: a workflow that implements the oldest pickable `ready-for-agent` issue and opens the PR as the bot; terms, what each failure does (hand back, release, chain or stop), the scheduled sweep, setup and secret rotation.
- [`repair-checks.md`](repair-checks.md) — how failed checks on open PRs get fixed: `/implement-issue` waits for its PR's checks, and the workflow that repairs red PRs with Claude Code; what makes a PR due, the two-attempt limit, outside failures, setup.
- [`resolve-conflicts.md`](resolve-conflicts.md) — the workflow that merges `master` into open PRs that conflict with it, with Claude Code, and pushes the resolution as the bot; when it checks, what a PR needs to be picked, when it hands a PR to a human, setup.
- [`weekly-followup-triage.md`](weekly-followup-triage.md) — the weekly AI run that marks settled follow-ups and Needs-a-decision findings of merged PRs and asks about the rest; item states, marks, the marking script.
- [`architecture-audit.md`](architecture-audit.md) — the weekly AI audit of code against `audit` rules, ADRs and descriptive docs; scope, finding kinds, the rolling "Architecture drift" issue.
