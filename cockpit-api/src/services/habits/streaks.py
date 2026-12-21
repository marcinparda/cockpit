"""Pure-function Period and streak calculation for habits.

No database access, no FastAPI imports. Accepts plain habit-like objects.

A Habit's Schedule history is a list of "once every N days" rules, each in
force from its start day. Period k of a Schedule is
``[start + N*(k-1), start + N*k - 1]``. The Periods of consecutive Schedules form
one sequence: the Period a Schedule change cuts short is clipped at the change
day and counts only if it was completed.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Protocol


class ScheduleLike(Protocol):
    """Structural type: one Schedule of a Habit."""

    @property
    def start_date(self) -> date: ...

    @property
    def interval_days(self) -> int: ...


class HabitLike(Protocol):
    """Structural type: any object with the habit streak fields."""

    streak_mode: str
    best_streak: int

    @property
    def schedules(self) -> Sequence[ScheduleLike]: ...


@dataclass(frozen=True)
class Period:
    """An inclusive window of days. ``cut`` marks a Period clipped by a Schedule change."""

    start: date
    end: date
    cut: bool = False

    def days(self) -> list[date]:
        return [self.start + timedelta(days=i) for i in range((self.end - self.start).days + 1)]

    def contains_any(self, dates: set[date]) -> bool:
        return any(self.start <= d <= self.end for d in dates)

    def contains_all(self, dates: set[date]) -> bool:
        return all(day in dates for day in self.days())


@dataclass
class StreakResult:
    current_streak: int
    best_streak: int
    last_period_completed: bool


def current_period(schedules: Sequence[ScheduleLike], today: date) -> Period | None:
    """Return the Period of the latest Schedule that contains today.

    None when there is no Schedule or today is before the latest Schedule starts.
    """
    if not schedules:
        return None
    latest = max(schedules, key=lambda s: s.start_date)
    if today < latest.start_date:
        return None
    n = latest.interval_days
    offset = ((today - latest.start_date).days // n) * n
    start = latest.start_date + timedelta(days=offset)
    return Period(start, start + timedelta(days=n - 1))


def build_periods(schedules: Sequence[ScheduleLike], today: date) -> list[Period]:
    """Return every Period from the first Schedule up to and including the current one, oldest first.

    Schedules that start after today are ignored.
    """
    ordered = sorted((s for s in schedules if s.start_date <= today), key=lambda s: s.start_date)
    periods: list[Period] = []
    for i, schedule in enumerate(ordered):
        n = schedule.interval_days
        next_start = ordered[i + 1].start_date if i + 1 < len(ordered) else None
        start = schedule.start_date
        while start <= today:
            end = start + timedelta(days=n - 1)
            if next_start is not None and end >= next_start:
                periods.append(Period(start, next_start - timedelta(days=1), cut=True))
                break
            periods.append(Period(start, end))
            start = end + timedelta(days=1)
    return periods


def calculate_streak(
    habit: HabitLike,
    logged_dates: list[date],
    frozen_dates: list[date],
    today: date | None = None,
) -> StreakResult:
    """Calculate the current and best streak for a habit.

    Args:
      habit: Object with streak_mode, schedules (start_date, interval_days), best_streak.
      logged_dates: Dates on which the habit was completed.
      frozen_dates: Days frozen for the habit by Streak freezes.
      today: Reference date (defaults to date.today()).

    Returns:
      StreakResult with current_streak, best_streak, last_period_completed.
    """
    if today is None:
        today = date.today()

    if habit.streak_mode == "none":
        return StreakResult(
            current_streak=0,
            best_streak=habit.best_streak,
            last_period_completed=False,
        )

    logged_set: set[date] = set(logged_dates)
    frozen_set: set[date] = set(frozen_dates)

    periods = build_periods(habit.schedules, today)
    in_progress = current_period(habit.schedules, today)

    current_streak = 0
    used_grace = False
    last_period_completed = False

    for period in reversed(periods):
        completed = _is_period_completed(period, logged_set)

        # The in-progress Period never breaks a Streak: it counts when completed, else is skipped.
        if period == in_progress:
            last_period_completed = completed
            if completed:
                current_streak += 1
            continue

        # A Period cut short by a Schedule change is neither due nor a miss unless completed.
        if period.cut and not completed:
            continue

        # A frozen Period neither counts nor misses, and does not reset the grace.
        if _is_period_frozen(period, frozen_set):
            continue

        if completed:
            current_streak += 1
            used_grace = False
        elif habit.streak_mode == "soft" and not used_grace:
            used_grace = True  # grace: do not increment but do not break yet
        else:
            break  # hard mode miss, or second consecutive miss in soft mode

    best = max(current_streak, habit.best_streak)
    return StreakResult(
        current_streak=current_streak,
        best_streak=best,
        last_period_completed=last_period_completed,
    )


def _is_period_completed(period: Period, logged_dates: set[date]) -> bool:
    """A Period is completed by at least one done Entry on any of its days."""
    return period.contains_any(logged_dates)


def _is_period_frozen(period: Period, frozen_set: set[date]) -> bool:
    """A Period is frozen only when every one of its days is frozen."""
    return period.contains_all(frozen_set)
