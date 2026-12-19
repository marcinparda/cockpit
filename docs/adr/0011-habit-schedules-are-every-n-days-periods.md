# Habit schedules are every-N-days Periods anchored on the Schedule start

Enforced by: audit

A Habit's Schedule is a single "once every N days" rule (daily 1, weekly 7, monthly 30). Its Periods are consecutive N-day windows counted from the day the Schedule started: the Habit's creation day (in the User's Settings timezone, UTC if none), or the day the Schedule was last changed. A Period is completed by one done Entry on any of its days. Streaks, the Daily reminder and the Habit report all count these same Periods, so they never disagree.

## Considered options

- **Calendar-aligned periods (ISO Mon–Sun weeks, calendar months)**: rejected. Periods would start before the Habit existed, and a week cut by a Report period has no clean count.
- **"X times per week" (`custom_days_per_week`)**: dropped. One completion per Period keeps done/due, Streaks and Perfect days on one rule; existing Habits convert to every ⌊7/X⌋ days.
- **Re-reading all history under the current Schedule**: rejected. Changing a Schedule would rewrite past Streaks and reports, so Schedule history is kept instead.

## Consequences

- Each Habit keeps a history of Schedules (start day, N). A change starts a new Schedule that day; the old Schedule's Period it cuts short counts only if it was completed. Several changes on one day collapse into the last.
- Periods of consecutive Schedules form one sequence, so a Streak carries over a Schedule change.
- Switching to creation-anchored Periods changes existing Streaks once, with no data migration; stored best streaks stay as they are.
