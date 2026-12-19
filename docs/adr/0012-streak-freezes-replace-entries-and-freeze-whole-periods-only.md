# Streak freezes replace Entries and freeze whole Periods only

Enforced by: audit

A Streak freeze is one record: an inclusive date range, one or more Habits and an optional reason. Freezes are unlimited and may overlap; a day is frozen for a Habit when any freeze naming it covers the day. Two rules follow from "a frozen day is neither due nor missed":

- **Saving a freeze deletes the Entries of its Habits on its days.** The UI lists them and asks for confirmation first; the API rejects creating or changing an Entry on a frozen day. Shrinking or deleting a freeze restores nothing: those days become _not logged_.
- **A Period is frozen only when every one of its days is frozen.** A frozen Period neither counts nor breaks the Streak, is not due in the Habit report, and drops its Habit out of Perfect days and the Daily reminder. A Period with at least one unfrozen day is due as usual.

## Considered options

- **Per-day freezes with a monthly cap** (the old design: one row per Habit and day, two per Habit and month): rejected. A holiday needed one row per day, nothing listed or deleted them, and the cap was only counted in the browser.
- **Frozen days that keep their Entries**: rejected. A day would be both frozen and logged, so Streaks, the report and the heatmap would each need a rule for which wins. No Entries on frozen days keeps one meaning per day.
- **One frozen day freezes the whole Period** (the old rule): rejected. One frozen day protected a whole 30-day Period, so a single freeze could excuse a month.

## Consequences

- Deleting a Habit removes it from its freezes, and a freeze left with no Habits is deleted. An archived Habit may stay on a freeze that names it but cannot be newly added.
- Removed Entries are not recoverable; the confirmation in the wizard is the only guard.
- The per-day freeze table and its rows were dropped, not migrated (the feature was never used).
