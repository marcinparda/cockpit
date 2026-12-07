---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

> **Local modification:** this cockpit copy ends with /review-fix instead of /code-review, and drops the upstream line on when to run typecheck and tests: hooks and `make check` enforce them (`docs/standards/global/quality-gate.md`). Re-apply when re-vendoring the skill.

Implement the work described by the user in the spec or tickets.

Use /tdd where possible, at pre-agreed seams.

Commit your work to the current branch.

Once done, run /review-fix with the branch's base as the fixed point and the spec or tickets as the spec source (an issue number, a path, or the spec as given in the conversation). Give its report to the user in the chat.
