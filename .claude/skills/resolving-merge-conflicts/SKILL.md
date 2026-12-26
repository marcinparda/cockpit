---
name: resolving-merge-conflicts
description: "Use when you need to resolve an in-progress git merge/rebase conflict."
---

> **Local modification:** this cockpit copy replaces step 4's "discover the automated checks" with `make check` (`docs/standards/global/quality-gate.md`). Re-apply when re-vendoring the skill.
>
> **Local modification:** in an unattended CI conflict-resolve run (`docs/agents/resolve-conflicts.md`), step 3's "never `--abort`" does not apply to a hunk that cannot be resolved: run `git merge --abort`, push nothing and hand the PR to a human as the run's prompt says.

1. **See the current state** of the merge/rebase. Check git history, and the conflicting files.

2. **Find the primary sources** for each conflict. Understand deeply why each change was made, and what the original intent was. Read the commit messages, check the PRs, check original issues/tickets.

3. **Resolve each hunk.** Preserve both intents where possible. Where incompatible, pick the one matching the merge's stated goal and note the trade-off. Do **not** invent new behaviour. Always resolve; never `--abort`.

4. **Fix what the merge broke** until `make check` passes.

5. **Finish the merge/rebase.** Stage everything and commit. If rebasing, continue the rebase process until all commits are rebased.
