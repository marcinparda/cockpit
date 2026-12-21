"""Pure-function Habit report: counting, comparison, Perfect days, streak lines, numbers and journal.

No database access, no FastAPI imports. Rules live in CONTEXT.md (Habit report, Report period, Perfect day).
One unit of _due_ per Period; a Period is done when any of its days holds a done Entry, wherever it falls
relative to the Report period.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Protocol
from uuid import UUID

from src.services.habits import streak_service
from src.services.habits.schemas import (
    HabitReportResponse,
    ReportHabitRow,
    ReportJournalBlock,
    ReportJournalEntry,
    ReportNumbersRow,
    ReportStreakLine,
    ReportSummary,
)


class ReportHabit(streak_service.HabitLike, Protocol):
    id: UUID
    name: str
    icon: str
    color: str | None
    type: str
    target_value: float | None
    target_unit: str | None
    archived_at: date | None


class ReportEntry(Protocol):
    habit_id: UUID
    logged_at: date
    numeric_value: float | None
    text_value: str | None


@dataclass
class _Counts:
    done: int = 0
    due: int = 0

    def add(self, other: "_Counts") -> None:
        self.done += other.done
        self.due += other.due


@dataclass(frozen=True)
class _HabitPeriods:
    """A Habit's Periods as seen from the range's last day ``end``.

    ``archived`` says the Habit was archived within the range, so no Period is in progress at ``end``.
    """

    periods: list[streak_service.Period]
    end: date
    archived: bool

    def in_range(self, start: date) -> list[streak_service.Period]:
        """The Periods overlapping ``start``..``end``."""
        return [p for p in self.periods if p.end >= start and p.start <= self.end]

    def in_progress(self, period: streak_service.Period) -> bool:
        return not self.archived and period.start <= self.end <= period.end

    def is_due(self, period: streak_service.Period, completed: bool, frozen: bool) -> bool:
        """A Period is due unless it is frozen, or cut short and not in progress; completing it makes it due."""
        return completed or not (frozen or (period.cut and not self.in_progress(period)))


def _periods(habit: ReportHabit, end: date) -> _HabitPeriods:
    """The Habit's Periods around ``end``; the one cut by the archive day is clipped there.

    Periods are built from every Schedule that started by ``end`` or later, so a Period a later Schedule
    change cut short is judged the way it is today, not as if it had run its full length.
    """
    archive_cap = habit.archived_at - timedelta(days=1) if habit.archived_at else None
    archived = archive_cap is not None and archive_cap <= end
    if archive_cap is not None and archived:
        periods = streak_service.build_periods(habit.schedules, archive_cap)
        if periods and periods[-1].end > archive_cap:
            periods[-1] = streak_service.Period(periods[-1].start, archive_cap, cut=True)
    else:
        horizon = max([end, *(s.start_date for s in habit.schedules)])
        periods = streak_service.build_periods(habit.schedules, horizon)
    return _HabitPeriods(periods, end, archived)


def _due_in_range(
    habit_periods: _HabitPeriods, logged: set[date], freezes: set[date], start: date
) -> list[tuple[streak_service.Period, bool]]:
    """The due Periods overlapping the range, each with whether it was completed."""
    due = []
    for p in habit_periods.in_range(start):
        completed = p.contains_any(logged)
        if habit_periods.is_due(p, completed, p.contains_all(freezes)):
            due.append((p, completed))
    return due


def _count(habit_periods: _HabitPeriods, logged: set[date], freezes: set[date], start: date) -> _Counts:
    due = _due_in_range(habit_periods, logged, freezes, start)
    return _Counts(done=sum(1 for _, completed in due if completed), due=len(due))


def _listed(habit: ReportHabit, start: date, end: date) -> bool:
    """A Habit is listed when it existed during any part of the range."""
    if not habit.schedules or min(s.start_date for s in habit.schedules) > end:
        return False
    return habit.archived_at is None or habit.archived_at > start


def _streak_line(
    habit: ReportHabit,
    habit_periods: _HabitPeriods,
    logged: set[date],
    freezes: set[date],
    start: date,
) -> ReportStreakLine:
    """Replay the Periods oldest first with the streak rules; keep what happens in the range."""
    run = 0
    graced = False
    best = 0
    broken: list[int] = []
    frozen = 0
    for p in habit_periods.periods:
        if p.start > habit_periods.end:
            break
        in_range = p.end >= start
        if in_range and p.contains_all(freezes):
            frozen += 1
        completed = p.contains_any(logged)
        if habit_periods.in_progress(p):
            if completed:
                run += 1
        elif (p.cut and not completed) or p.contains_all(freezes):
            continue
        elif completed:
            run += 1
            graced = False
        elif habit.streak_mode == "soft" and not graced:
            graced = True
        else:
            if run > 0 and in_range:
                broken.append(run)
            run = 0
            graced = False
        if in_range:
            best = max(best, run)
    return ReportStreakLine(current=run, best=best, broken=broken, frozen=frozen)


def _perfect_days(per_habit: Sequence[tuple[_HabitPeriods, set[date], set[date]]], start: date, end: date) -> int:
    """Days on which every covering Period is completed; a frozen or not due Period drops its Habit out."""
    covering: dict[date, list[bool]] = {}
    for habit_periods, logged, freezes in per_habit:
        for p, completed in _due_in_range(habit_periods, logged, freezes, start):
            if p.contains_all(freezes):
                continue
            for day in p.days():
                if start <= day <= end:
                    covering.setdefault(day, []).append(completed)
    return sum(1 for flags in covering.values() if all(flags))


def _rate(counts: _Counts) -> float | None:
    """Done ÷ due; None when nothing is due."""
    return counts.done / counts.due if counts.due else None


def build_report(
    habits: Sequence[ReportHabit],
    logged_by_habit: Mapping[UUID, Sequence[date]],
    freezes_by_habit: Mapping[UUID, Sequence[date]],
    entries: Sequence[ReportEntry],
    start: date,
    end: date,
) -> HabitReportResponse:
    """Build the Habit report of ``start``..``end`` (inclusive), compared with the equal-length range before it."""
    length = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=length - 1)

    listed = [h for h in habits if _listed(h, start, end)]
    totals, prev_totals = _Counts(), _Counts()
    rows: list[ReportHabitRow] = []
    perfect_input: list[tuple[_HabitPeriods, set[date], set[date]]] = []

    for h in listed:
        logged = set(logged_by_habit.get(h.id, ()))
        freezes = set(freezes_by_habit.get(h.id, ()))
        periods = _periods(h, end)
        counts = _count(periods, logged, freezes, start)
        prev = _count(_periods(h, prev_end), logged, freezes, prev_start)
        totals.add(counts)
        prev_totals.add(prev)
        perfect_input.append((periods, logged, freezes))
        is_new = prev.due == 0
        rows.append(
            ReportHabitRow(
                habit_id=h.id,
                name=h.name,
                icon=h.icon,
                color=h.color,
                done=counts.done,
                due=counts.due,
                rate=_rate(counts),
                previous_due=prev.due,
                change=None if is_new else counts.done - prev.done,
                is_new=is_new,
                streak=None if h.streak_mode == "none" else _streak_line(h, periods, logged, freezes, start),
            )
        )

    # Highest rate first; Habits with nothing due last. The sort is stable, so ties keep the Habit order.
    rows.sort(key=lambda r: (r.rate is None, -(r.rate or 0.0)))

    rate, prev_rate = _rate(totals), _rate(prev_totals)
    change_pp = round(rate * 100 - prev_rate * 100) if rate is not None and prev_rate is not None else None
    summary = ReportSummary(
        done=totals.done,
        due=totals.due,
        rate=rate,
        previous_rate=prev_rate,
        change_pp=change_pp,
        perfect_days=_perfect_days(perfect_input, start, end),
    )

    in_range = [e for e in entries if start <= e.logged_at <= end]
    numbers: list[ReportNumbersRow] = []
    journal: list[ReportJournalBlock] = []
    for h in listed:
        mine = sorted((e for e in in_range if e.habit_id == h.id), key=lambda e: e.logged_at)
        if h.type == "numeric":
            values = [e.numeric_value for e in mine if e.numeric_value is not None]
            total = sum(values)
            numbers.append(
                ReportNumbersRow(
                    habit_id=h.id,
                    name=h.name,
                    icon=h.icon,
                    unit=h.target_unit,
                    total=total,
                    average=total / len(values) if values else None,
                    days_at_target=(
                        sum(1 for v in values if v >= h.target_value) if h.target_value is not None else None
                    ),
                )
            )
        elif h.type == "text":
            journal.append(
                ReportJournalBlock(
                    habit_id=h.id,
                    name=h.name,
                    icon=h.icon,
                    entries=[ReportJournalEntry(date=e.logged_at, text=e.text_value) for e in mine if e.text_value],
                )
            )

    return HabitReportResponse(
        from_date=start,
        to_date=end,
        previous_from_date=prev_start,
        previous_to_date=prev_end,
        summary=summary,
        habits=rows,
        numbers=numbers,
        journal=journal,
    )
