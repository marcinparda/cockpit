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

    def test_weekly_period_frozen_only_when_every_day_frozen(self):
        """A freeze covers a Period only when all its days are frozen, not an ISO week."""
        from src.services.habits.streak_service import calculate_streak

        # Periods: 05-07..05-13, 05-14..05-20, 05-21..05-27 (Thursday-anchored)
        habit = HabitStub(streak_mode="soft", schedules=[Sched(date(2026, 4, 30), 7)])
        today = date(2026, 5, 21)
        logged_dates = [date(2026, 5, 8)]
        # The middle Period 05-14..05-20 is frozen on all 7 days: skipped, neither counted nor a miss
        week = [date(2026, 5, 14) + timedelta(days=i) for i in range(7)]
        result = calculate_streak(habit, logged_dates, week, today=today)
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


class TestEveryNDays:
    def test_every_three_days_counted_per_period(self):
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


def _days(start: date, n: int) -> list[date]:
    return [start + timedelta(days=i) for i in range(n)]


class TestFrozenPeriods:
    """A Period is frozen only when every one of its days is frozen."""

    def test_weekly_with_five_of_seven_days_frozen_is_still_due(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 4, 30), 7)])
        today = date(2026, 5, 21)  # Periods 04-30.., 05-07.., 05-14.., 05-21..
        logged = [date(2026, 4, 30), date(2026, 5, 7), date(2026, 5, 21)]
        frozen = _days(date(2026, 5, 14), 5)  # 5 of the 7 days of the 05-14 Period
        assert _count(habit, logged, today, frozen) == 1  # the 05-14 Period is a miss: only the current one counts

    def test_weekly_fully_frozen_is_skipped_in_hard_mode(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 4, 30), 7)])
        today = date(2026, 5, 21)
        logged = [date(2026, 4, 30), date(2026, 5, 7), date(2026, 5, 21)]
        assert _count(habit, logged, today, _days(date(2026, 5, 14), 7)) == 3

    def test_one_frozen_day_does_not_protect_a_30_day_period(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 1, 1), 30)])
        today = date(2026, 3, 15)  # Periods 01-01.., 01-31.., 03-02..
        logged = [date(2026, 1, 5), date(2026, 3, 2)]
        assert _count(habit, logged, today, [date(2026, 2, 10)]) == 1  # the 01-31 Period is a miss

    def test_thirty_day_period_frozen_on_every_day_is_skipped(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 1, 1), 30)])
        today = date(2026, 3, 15)
        logged = [date(2026, 1, 5), date(2026, 3, 2)]
        assert _count(habit, logged, today, _days(date(2026, 1, 31), 30)) == 2

    def test_every_two_days_needs_both_days_frozen(self):
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 1), 2)])
        today = date(2026, 5, 9)  # Periods 05-01/02, 03/04, 05/06, 07/08, 09/10
        logged = [date(2026, 5, 1), date(2026, 5, 3), date(2026, 5, 9)]
        assert _count(habit, logged, today, [date(2026, 5, 5)]) == 1  # half frozen: 05-05 Period missed
        assert _count(habit, logged, today, _days(date(2026, 5, 5), 4)) == 3  # 05-05..08 frozen: both skipped

    def test_freeze_crossing_a_schedule_change_covers_the_cut_period(self):
        # Weekly from 05-01 (05-01..07, 05-08..14); daily from 05-12, so 05-08..05-11 is cut short.
        habit = HabitStub(streak_mode="hard", schedules=[Sched(date(2026, 5, 1), 7), Sched(date(2026, 5, 12), 1)])
        today = date(2026, 5, 14)
        logged = [date(2026, 5, 3), date(2026, 5, 14)]
        # Frozen 05-08..05-12: the cut Period 05-08..11 is fully frozen, and so is the daily Period 05-12
        assert _count(habit, logged, today, _days(date(2026, 5, 8), 5)) == 1  # 05-13 missed breaks before 05-03
        logged = [date(2026, 5, 3), date(2026, 5, 13), date(2026, 5, 14)]
        assert _count(habit, logged, today, _days(date(2026, 5, 8), 5)) == 3

    def test_frozen_period_does_not_use_up_the_soft_grace(self):
        habit = HabitStub(streak_mode="soft")
        today = date(2026, 5, 21)
        logged = [today, today - timedelta(days=3), today - timedelta(days=5)]
        # 05-19 frozen, 05-18 missed (grace), 05-17 done... a second miss would break
        assert _count(habit, logged, today, [today - timedelta(days=2)]) == 3
