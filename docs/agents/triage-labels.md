# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

## The `spec` label

`spec` is not a state role: it says what **kind** of issue it is (a parent spec), separate from who builds it. Every spec gets it.

| Spec | Labels |
| --- | --- |
| Built directly, by an agent | `spec` + `ready-for-agent` |
| Built directly, by a human | `spec` + `ready-for-human` |
| Split into tickets | only `spec`: the work is in its tickets, which carry the ready labels |

`/to-spec` asks which of the three before it publishes. `/to-tickets` removes a ready label from the parent spec before it publishes the first ticket and adds `spec` if it is missing. The [pickup run](pickup-run.md) skips a `spec` issue while any of its tickets is open, even with `ready-for-agent`; once they are all closed the label works normally. `/pr` never copies `spec` to a PR. What happens when the last ticket closes: [specs and tickets](issue-tracker.md#specs-and-tickets).

`ready-for-human` also appears on a **PR**: the [resolve-conflicts run](resolve-conflicts.md) adds it to a PR whose merge conflict it could not resolve. Later checks skip a PR carrying it; removing the label allows another try. The [repair-checks run](repair-checks.md) adds it too, after two failed attempts to fix a PR's failed checks; both runs skip a PR carrying it, and removing it resets the count of attempts.

There is no `blocked` label: an issue that waits for other work keeps its label and carries a [blocker](issue-tracker.md#blocked-by-other-work) set while planning instead.

Edit the right-hand column to match whatever vocabulary you actually use.
