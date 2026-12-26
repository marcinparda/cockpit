# year-goals-ui

Presentational Year Goals components.

| Component     | Purpose                                                                         |
| ------------- | ------------------------------------------------------------------------------- |
| `EmptyState`  | A page with nothing to show yet: title, description, an action                  |
| `ProgressPop` | Wraps a number: jump, "+1" and burst when it goes up; still with reduced motion |
| `GoalReached` | Confetti and a banner with the goal's name; only the banner with reduced motion |

Tags: `scope:year-goals`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)).

## Running unit tests

Run `nx test year-goals-ui`.
