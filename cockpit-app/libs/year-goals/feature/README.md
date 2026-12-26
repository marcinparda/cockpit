# year-goals-feature

Data-connected Year Goals containers: the access gate (`YearGoalsGate`, which needs the `year_goals` Feature's `read` Permission and tells a User without it that they have no access) and the pages `YearPage` (main screen), `MonthPage` and `PlanPage`, each with an empty state until goals exist.

Tags: `scope:year-goals`, `type:feature`. The Year Goals App only routes to these pages.

## Running unit tests

Run `nx test year-goals-feature`.
