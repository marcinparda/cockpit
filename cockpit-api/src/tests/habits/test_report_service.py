"""Unit tests for report_service.py — the Habit report's counting rules, as pure functions."""

import uuid
from dataclasses import dataclass, field
from datetime import date

from src.services.habits.report_service import build_report


@dataclass
class Sched:
    start_date: date
    interval_days: int


@dataclass(eq=False)
class HabitStub:
    name: str = "Run"
    type: str = "boolean"
    streak_mode: str = "soft"
    start: date = date(2026, 1, 1)
    interval: int = 1
    archived_at: date | None = None
    target_value: float | None = None
    target_unit: str | None = None
    id: uuid.UUID = field(default_factory=uuid.uuid4)
    icon: str = "run"
    color: str | None = None
    best_streak: int = 0
    schedules: list = field(default_factory=list)

    def __post_init__(self):
        if not self.schedules:
            self.schedules = [Sched(self.start, self.interval)]


@dataclass
class EntryStub:
    habit_id: uuid.UUID
    logged_at: date
    boolean_value: bool | None = True
    numeric_value: float | None = None
    text_value: str | None = None


def d(day: int, month: int = 6) -> date:
    return date(2026, month, day)


def report(habits, logged=None, freezes=None, entries=None, frm=None, to=None):
    frm, to = frm or d(11), to or d(14)
    logged = {h.id: dates for h, dates in (logged or {}).items()}
    freezes = {h.id: dates for h, dates in (freezes or {}).items()}
    return build_report(habits, logged, freezes, entries or [], frm, to)


def row(rep, habit):
    return next(r for r in rep.habits if r.habit_id == habit.id)


class TestCounting:
    def test_daily_habit_counts_one_unit_per_day_including_today(self):
        h = HabitStub()
        rep = report([h], {h: [d(11), d(12), d(13)]})
        assert (row(rep, h).done, row(rep, h).due) == (3, 4)  # today 14 is due, 0/1

    def test_period_straddling_the_range_start_is_judged_on_all_its_days(self):
        h = HabitStub(start=d(1), interval=7)  # periods 1-7, 8-14
        rep = report([h], {h: [d(9)]}, frm=d(11), to=d(14))  # entry on 9 is outside the range
        assert (row(rep, h).done, row(rep, h).due) == (1, 1)

    def test_period_straddling_the_range_end_counts_entries_after_to(self):
        h = HabitStub(start=d(1), interval=7)
        rep = report([h], {h: [d(3), d(14)]}, frm=d(1), to=d(10))
        assert (row(rep, h).done, row(rep, h).due) == (2, 2)

    def test_in_progress_period_is_due_and_uncompleted(self):
        h = HabitStub(start=d(8), interval=7)
        rep = report([h], {h: []}, frm=d(11), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (0, 1)

    def test_frozen_period_not_due_unless_completed(self):
        h = HabitStub()
        rep = report([h], {h: [d(12)]}, {h: [d(12), d(13)]}, frm=d(11), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (1, 3)  # 11 missed, 12 done, 13 frozen (skipped), 14 missed

    def test_weekly_period_with_some_unfrozen_days_is_still_due(self):
        h = HabitStub(start=d(1), interval=7)  # periods 1-7, 8-14
        rep = report([h], {h: []}, {h: [d(8), d(9), d(10), d(11), d(12)]}, frm=d(8), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (0, 1)

    def test_weekly_period_frozen_on_every_day_is_not_due(self):
        h = HabitStub(start=d(1), interval=7)
        rep = report([h], {h: []}, {h: [d(8 + i) for i in range(7)]}, frm=d(8), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (0, 0)

    def test_not_due_before_creation(self):
        h = HabitStub(start=d(13))
        rep = report([h], {h: []}, frm=d(11), to=d(14))
        assert row(rep, h).due == 2

    def test_period_cut_by_archive_is_due_only_when_completed(self):
        h = HabitStub(start=d(1), interval=7, archived_at=d(11))  # periods 1-7, 8-14 cut at 10
        rep = report([h], {h: []}, frm=d(1), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (0, 1)
        rep = report([h], {h: [d(9)]}, frm=d(1), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (1, 2)

    def test_archived_before_range_is_not_listed(self):
        h = HabitStub(archived_at=d(11))
        assert report([h], {h: []}, frm=d(11), to=d(14)).habits == []

    def test_created_after_range_is_not_listed(self):
        h = HabitStub(start=d(15))
        assert report([h], frm=d(11), to=d(14)).habits == []

    def test_archived_inside_range_stops_due_from_archive_day(self):
        h = HabitStub(archived_at=d(13))
        rep = report([h], {h: [d(11)]}, frm=d(11), to=d(14))
        assert (row(rep, h).done, row(rep, h).due) == (1, 2)


class TestComparison:
    def test_previous_period_is_equal_length_range_before_from(self):
        h = HabitStub()
        rep = report([h], {h: [d(9), d(10), d(11), d(12), d(13), d(14)]}, frm=d(11), to=d(14))
        assert (rep.previous_from_date, rep.previous_to_date) == (d(7), d(10))
        r = row(rep, h)
        assert (r.done, r.due, r.previous_due, r.change, r.is_new) == (4, 4, 4, 2, False)

    def test_new_when_nothing_was_due_before(self):
        h = HabitStub(start=d(11))
        r = row(report([h], {h: [d(11)]}), h)
        assert r.is_new and r.change is None

    def test_summary_rate_and_pp_change(self):
        h = HabitStub()
        rep = report([h], {h: [d(7), d(11), d(12), d(13)]}, frm=d(11), to=d(14))
        assert (rep.summary.done, rep.summary.due) == (3, 4)
        assert rep.summary.rate == 0.75
        assert rep.summary.previous_rate == 0.25
        assert rep.summary.change_pp == 50

    def test_summary_without_previous_due_has_no_change(self):
        h = HabitStub(start=d(11))
        assert report([h], {h: [d(11)]}).summary.change_pp is None


class TestOrderingAndPerfectDays:
    def test_sorted_by_rate_desc_with_nothing_due_last(self):
        low = HabitStub(name="low")
        high = HabitStub(name="high")
        none_due = HabitStub(name="nodue", start=d(1), interval=30, streak_mode="none")
        rep = report([low, high, none_due], {low: [d(11)], high: [d(11), d(12), d(13), d(14)], none_due: []})
        assert [r.name for r in rep.habits][:2] == ["high", "low"]

    def test_perfect_days_need_every_covering_period_completed(self):
        daily = HabitStub(name="daily")
        weekly = HabitStub(name="weekly", start=d(8), interval=7)
        # weekly period 8-14 completed on 12 -> days 11..14 covered; daily done on 11, 12, 13 only
        rep = report([daily, weekly], {daily: [d(11), d(12), d(13)], weekly: [d(12)]})
        assert rep.summary.perfect_days == 3

    def test_frozen_period_drops_out_of_a_day(self):
        daily = HabitStub(name="daily")
        other = HabitStub(name="other")
        rep = report([daily, other], {daily: [d(11)], other: []}, {other: [d(11)]}, frm=d(11), to=d(11))
        assert rep.summary.perfect_days == 1

    def test_day_no_habit_covers_is_never_perfect(self):
        h = HabitStub(start=d(13))
        assert report([h], {h: [d(13), d(14)]}, frm=d(11), to=d(14)).summary.perfect_days == 2


class TestStreakLine:
    def test_streak_best_and_broken(self):
        h = HabitStub(streak_mode="hard")
        # 1..3 done, 4 missed (broken 3), 5..7 done, 8 missed (broken 3), 9..10 done
        logged = [d(1), d(2), d(3), d(5), d(6), d(7), d(9), d(10)]
        rep = report([h], {h: logged}, frm=d(1), to=d(10))
        s = row(rep, h).streak
        assert (s.current, s.best, s.broken) == (2, 3, [3, 3])

    def test_broken_only_counts_streaks_ended_inside_the_range(self):
        h = HabitStub(streak_mode="hard")
        rep = report([h], {h: [d(1), d(2), d(4)]}, frm=d(4), to=d(4))
        s = row(rep, h).streak
        assert (s.current, s.broken) == (1, [])

    def test_streak_mode_none_has_no_streak_line(self):
        h = HabitStub(streak_mode="none")
        assert row(report([h], {h: [d(11)]}), h).streak is None

    def test_in_progress_period_does_not_break(self):
        h = HabitStub(streak_mode="hard")
        s = row(report([h], {h: [d(12), d(13)]}, frm=d(11), to=d(14)), h).streak
        assert (s.current, s.broken) == (2, [])


class TestNumbersAndJournal:
    def test_numbers_total_average_days_at_target(self):
        h = HabitStub(name="Water", type="numeric", target_value=2.0, target_unit="l")
        entries = [
            EntryStub(h.id, d(11), None, 2.5),
            EntryStub(h.id, d(12), None, 1.5),
            EntryStub(h.id, d(13), None, 2.0),
            EntryStub(h.id, d(1), None, 9.0),  # outside the range
        ]
        n = report([h], entries=[e for e in entries if e.logged_at >= d(11)]).numbers[0]
        assert (n.total, n.average, n.days_at_target, n.unit) == (6.0, 2.0, 2, "l")

    def test_journal_lists_text_entries_oldest_first(self):
        h = HabitStub(name="Gratitude", type="text")
        entries = [EntryStub(h.id, d(12), None, None, "b"), EntryStub(h.id, d(11), None, None, "a")]
        j = report([h], entries=entries).journal[0]
        assert [(e.date, e.text) for e in j.entries] == [(d(11), "a"), (d(12), "b")]

    def test_no_numbers_or_journal_without_such_habits(self):
        rep = report([HabitStub()])
        assert rep.numbers == [] and rep.journal == []


class TestLaterScheduleChange:
    def test_period_cut_by_a_later_schedule_change_is_judged_as_cut(self):
        # weekly Periods 1-7, 8-14; the Schedule changes to daily on 12, cutting 8-14 at 11
        h = HabitStub(schedules=[Sched(d(1), 7), Sched(d(12), 1)])
        rep = report([h], {h: []}, frm=d(1), to=d(10))
        assert (row(rep, h).done, row(rep, h).due) == (0, 2)  # 1-7 missed, 8-11 in progress at 10
        rep = report([h], {h: []}, frm=d(1), to=d(13))
        assert (row(rep, h).done, row(rep, h).due) == (0, 3)  # 1-7, cut 8-11 (not due), 12, 13

    def test_frozen_completed_period_drops_the_day_out_of_perfect_days(self):
        h = HabitStub()
        rep = report([h], {h: [d(11)]}, {h: [d(11)]}, frm=d(11), to=d(11))
        assert rep.summary.perfect_days == 0


class TestFrozenCount:
    def test_streak_line_counts_frozen_periods_in_the_report_period(self):
        h = HabitStub()
        rep = report([h], {h: [d(11)]}, {h: [d(12), d(13)]}, frm=d(11), to=d(14))
        assert row(rep, h).streak.frozen == 2

    def test_frozen_periods_before_the_report_period_are_not_counted(self):
        h = HabitStub()
        rep = report([h], {h: []}, {h: [d(5), d(6), d(12)]}, frm=d(11), to=d(14))
        assert row(rep, h).streak.frozen == 1

    def test_zero_when_nothing_is_frozen(self):
        h = HabitStub()
        assert row(report([h], {h: []}, frm=d(11), to=d(14)), h).streak.frozen == 0

    def test_perfect_day_drops_a_fully_frozen_habit(self):
        a, b = HabitStub(), HabitStub()
        rep = report([a, b], {a: [d(12)]}, {b: [d(12)]}, frm=d(12), to=d(12))
        assert rep.summary.perfect_days == 1
