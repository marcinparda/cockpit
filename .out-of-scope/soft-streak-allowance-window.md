# Configurable allowance window for soft Streak mode

Soft Streak mode doesn't get a configurable "K misses per week or month" allowance. It stays "a single missed Period between completed Periods is forgiven".

## Why this is out of scope

A K-per-window allowance adds a second counter to every Streak, report and reminder calculation, and every Habit would need its own window and K to configure. Planned absences (holidays, illness) are what an allowance would mostly be used for, and Streak freezes already cover them: they mark exact days for chosen Habits, and frozen Periods neither count nor break the Streak.

## Prior requests

- #136: "feat(habits): configurable allowance for soft streak mode" (closed as wontfix)
