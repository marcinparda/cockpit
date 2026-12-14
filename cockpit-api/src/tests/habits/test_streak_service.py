"""Unit tests for streak_service.py — pure function streak calculation."""

from dataclasses import dataclass, field
from datetime import date, timedelta


@dataclass
class Sched:
    start_date: date
    interval_days: int


@dataclass
class HabitStub:
    """Minimal habit-like object for testing streak logic."""

    streak_mode: str
    schedules: list = field(default_factory=lambda: [Sched(date(2026, 1, 1), 1)])
    best_streak: int = 0


class TestSoftStreakMode:
    def test_soft_one_missed_day_does_not_break_streak(self):
        """Soft mode: a single missed day should not break the streak (grace period)."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="soft")
        today = date(2026, 5, 21)
        # Completed 3 days ago, skipped yesterday, no completion today
        logged_dates = [today - timedelta(days=2)]
        result = calculate_streak(habit, logged_dates, [], today=today)
        assert result.current_streak >= 1

    def test_soft_two_consecutive_missed_days_break_streak(self):
        """Soft mode: two consecutive missed days should break the streak."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="soft")
        today = date(2026, 5, 21)
        # Completed 5 days ago, then two consecutive missed days before yesterday
        logged_dates = [today - timedelta(days=4)]
        result = calculate_streak(habit, logged_dates, [], today=today)
        assert result.current_streak == 0


class TestHardStreakMode:
    def test_hard_one_missed_day_breaks_streak(self):
        """Hard mode: a single missed day should immediately break the streak."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="hard")
        today = date(2026, 5, 21)
        # Completed 3 days ago but missed yesterday
        logged_dates = [today - timedelta(days=2)]
        result = calculate_streak(habit, logged_dates, [], today=today)
        assert result.current_streak == 0


class TestNoneStreakMode:
    def test_none_mode_always_returns_zero_current_streak(self):
        """None mode should always return current_streak=0 regardless of completions."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="none")
        today = date(2026, 5, 21)
        # Complete every day for 10 days — streak should still be 0
        logged_dates = [today - timedelta(days=i) for i in range(10)]
        result = calculate_streak(habit, logged_dates, [], today=today)
        assert result.current_streak == 0
        assert result.last_period_completed is False


class TestFreezeDates:
    def test_freeze_date_does_not_break_soft_streak(self):
        """A freeze date counts as neither completion nor miss; grace state is preserved."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="soft")
        today = date(2026, 5, 21)
        # Completed 2 days ago, yesterday was frozen — streak should survive
        logged_dates = [today - timedelta(days=2)]
        freeze_dates = [today - timedelta(days=1)]
        result = calculate_streak(habit, logged_dates, freeze_dates, today=today)
        assert result.current_streak >= 1

    def test_weekly_freeze_covers_entire_period(self):
        """A freeze date covers the whole Period it falls in, not an ISO week."""
        from src.services.habits.streak_service import calculate_streak

        # Periods: 05-07..05-13, 05-14..05-20, 05-21..05-27 (Thursday-anchored)
        habit = HabitStub(streak_mode="soft", schedules=[Sched(date(2026, 4, 30), 7)])
        today = date(2026, 5, 21)
        logged_dates = [date(2026, 5, 8)]
        # 05-14 is the first day of the middle Period: freezing it protects the whole Period
        result = calculate_streak(habit, logged_dates, [date(2026, 5, 14)], today=today)
        assert result.current_streak == 1  # 05-07 Period completed; the frozen one is skipped


class TestBestStreak:
    def test_best_streak_returns_max_of_running_and_stored(self):
        """best_streak is max(running current streak, habit.best_streak)."""
        from src.services.habits.streak_service import calculate_streak

        habit = HabitStub(streak_mode="hard", best_streak=10)
        today = date(2026, 5, 21)
        # Only 2 consecutive completions — running streak < stored best
        logged_dates = [today - timedelta(days=i) for i in range(2)]
        result = calculate_streak(habit, logged_dates, [], today=today)
        assert result.best_streak == 10


def _count(habit, logged, today, freezes=()):
    from src.services.habits.streak_service import calculate_streak

    return calculate_streak(habit, logged, list(freezes), today=today).current_streak


class TestPeriodBoundaries:
    def test_entry_on_last_day_of_period_completes_it(self):
        # Weekly from Thu 04-23: Periods 04-23..04-29, 04-30..05-06, 05-07..05-13 (current at 05-10)
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 4, 23), 7)])
        today = date(2026, 5, 10)
        assert _count(habit, [date(2026, 4, 29), date(2026, 5, 6), date(2026, 5, 7)], today) == 3

    def test_entry_on_first_day_of_next_period_does_not_complete_previous(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 4, 23), 7)])
        today = date(2026, 5, 10)
        # 04-30 belongs to the second Period, leaving the first one empty
        assert _count(habit, [date(2026, 4, 30), date(2026, 5, 7)], today) == 2

    def test_periods_are_not_iso_weeks(self):
        # Created Thursday: an entry on the next Monday is in the same Period as the Thursday
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 7), 7)])
        today = date(2026, 5, 20)
        assert _count(habit, [date(2026, 5, 11), date(2026, 5, 18)], today) == 2

    def test_creation_day_entry_counts(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 21), 3)])
        assert _count(habit, [date(2026, 5, 21)], date(2026, 5, 21)) == 1

    def test_periods_before_creation_are_not_misses(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 20), 1)])
        assert _count(habit, [date(2026, 5, 20), date(2026, 5, 21)], date(2026, 5, 21)) == 2


class TestScheduleChange:
    def test_cut_period_not_completed_is_neither_due_nor_a_miss(self):
        # Every 7 days from 05-01 (Periods 05-01..05-07, 05-08..05-14); changed to daily on 05-12.
        habit = HabitStub(
            streak_mode="hard",
            schedules=[Sched(date(2026, 5, 1), 7), Sched(date(2026, 5, 12), 1)],
        )
        today = date(2026, 5, 14)
        logged = [date(2026, 5, 3), date(2026, 5, 12), date(2026, 5, 13), date(2026, 5, 14)]
        # 05-08..05-11 (cut, no entry) is skipped, so the streak runs 05-01 period + 3 days
        assert _count(habit, logged, today) == 4

    def test_cut_period_completed_counts(self):
        habit = HabitStub(
            streak_mode="hard",
            schedules=[Sched(date(2026, 5, 1), 7), Sched(date(2026, 5, 12), 1)],
        )
        today = date(2026, 5, 13)
        logged = [date(2026, 5, 3), date(2026, 5, 9), date(2026, 5, 12), date(2026, 5, 13)]
        assert _count(habit, logged, today) == 4

    def test_entry_after_the_change_does_not_complete_the_cut_period(self):
        habit = HabitStub(
            streak_mode="hard",
            schedules=[Sched(date(2026, 5, 1), 7), Sched(date(2026, 5, 12), 3)],
        )
        today = date(2026, 5, 12)
        # 05-12 belongs to the new Schedule's first Period; the cut Period 05-08..05-11 stays empty and is skipped
        assert _count(habit, [date(2026, 5, 3), date(2026, 5, 12)], today) == 2

    def test_streak_carries_across_a_change(self):
        habit = HabitStub(
            streak_mode="hard",
            schedules=[Sched(date(2026, 5, 1), 2), Sched(date(2026, 5, 7), 3)],
        )
        today = date(2026, 5, 14)
        logged = [date(2026, 5, 1), date(2026, 5, 3), date(2026, 5, 6), date(2026, 5, 8), date(2026, 5, 12)]
        # Periods: 05-01/02, 05-03/04, 05-05/06 | 05-07..09, 05-10..12, 05-13..15 (current)
        assert _count(habit, logged, today) == 5

    def test_miss_after_old_schedule_breaks_across_change(self):
        habit = HabitStub(
            streak_mode="hard",
            schedules=[Sched(date(2026, 5, 1), 2), Sched(date(2026, 5, 7), 3)],
        )
        today = date(2026, 5, 14)
        logged = [date(2026, 5, 1), date(2026, 5, 8), date(2026, 5, 12)]
        # 05-03/04 and 05-05/06 missed -> hard streak is only the two new Periods
        assert _count(habit, logged, today) == 2


class TestCustomIntervalFrequency:
    def test_custom_interval_counted_per_period(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 3), 3)])
        today = date(2026, 5, 21)
        logged_dates = [today - timedelta(days=i * 3) for i in range(4)]
        assert _count(habit, logged_dates, today) >= 3


class TestPeriodHelpers:
    def test_current_period_of_latest_schedule(self):
        from src.services.habits.streak_service import Period, current_period

        schedules = [Sched(date(2026, 5, 1), 7), Sched(date(2026, 5, 12), 3)]
        assert current_period(schedules, date(2026, 5, 15)) == Period(date(2026, 5, 15), date(2026, 5, 17))

    def test_current_period_none_without_schedule(self):
        from src.services.habits.streak_service import current_period

        assert current_period([], date(2026, 5, 15)) is None
