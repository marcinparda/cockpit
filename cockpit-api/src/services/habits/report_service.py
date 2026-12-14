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

from src.services.habits.schemas import (
    HabitReportResponse,
    ReportHabitRow,
    ReportJournalBlock,
    ReportJournalEntry,
    ReportNumbersRow,
    ReportStreakLine,
    ReportSummary,
)
from src.services.habits.streak_service import HabitLike, Period, build_periods


class ReportHabit(HabitLike, Protocol):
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


def _periods(habit: ReportHabit, to: date) -> tuple[list[Period], bool]:
    """The Habit's Periods up to ``to``; the one cut by the archive day is clipped there.

    The bool says the Habit was archived within the range (no Period is then in progress).
    """
    cap = to
    archived = habit.archived_at is not None and habit.archived_at - timedelta(days=1) <= to
    if archived and habit.archived_at is not None:
        cap = habit.archived_at - timedelta(days=1)
    periods = build_periods(habit.schedules, cap)
    if archived and periods and periods[-1].end > cap:
        periods[-1] = Period(periods[-1].start, cap, cut=True)
    return periods, archived


def _is_due(period: Period, completed: bool, frozen: bool) -> bool:
    """A Period cut short or frozen is due only when it was completed."""
    return completed or not (period.cut or frozen)


def _count(periods: Sequence[Period], logged: set[date], freezes: set[date], start: date, end: date) -> _Counts:
    counts = _Counts()
    for p in periods:
        if p.end < start or p.start > end:
            continue
        completed = p.contains_any(logged)
        if _is_due(p, completed, p.contains_any(freezes)):
            counts.due += 1
            counts.done += completed
    return counts


def _listed(habit: ReportHabit, start: date, end: date) -> bool:
    """A Habit is listed when it existed during any part of the range."""
    if not habit.schedules or min(s.start_date for s in habit.schedules) > end:
        return False
    return habit.archived_at is None or habit.archived_at > start


def _streak_line(
    habit: ReportHabit,
    periods: Sequence[Period],
    logged: set[date],
    freezes: set[date],
    archived: bool,
    start: date,
) -> ReportStreakLine:
    """Replay the Periods oldest first with the streak rules; keep what happens in the range."""
    run = 0
    graced = False
    best = 0
    broken: list[int] = []
    for i, p in enumerate(periods):
        in_range = p.end >= start
        completed = p.contains_any(logged)
        in_progress = i == len(periods) - 1 and not archived and not p.cut
        if in_progress:
            if completed:
                run += 1
        elif p.cut and not completed or p.contains_any(freezes):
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
    return ReportStreakLine(current=run, best=best, broken=broken)


def _perfect_days(per_habit: Sequence[tuple[Sequence[Period], set[date], set[date]]], start: date, end: date) -> int:
    """Days on which every covering Period is completed; a Period that is not due drops the Habit out."""
    covering: dict[date, list[bool]] = {}
    for periods, logged, freezes in per_habit:
        for p in periods:
            if p.end < start or p.start > end:
                continue
            completed = p.contains_any(logged)
            if not _is_due(p, completed, p.contains_any(freezes)):
                continue
            for day in p.days():
                if start <= day <= end:
                    covering.setdefault(day, []).append(completed)
    return sum(1 for flags in covering.values() if all(flags))


def _rate(counts: _Counts) -> float | None:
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
    perfect_input: list[tuple[Sequence[Period], set[date], set[date]]] = []

    for h in listed:
        logged = set(logged_by_habit.get(h.id, ()))
        freezes = set(freezes_by_habit.get(h.id, ()))
        periods, archived = _periods(h, end)
        counts = _count(periods, logged, freezes, start, end)
        prev_periods, _ = _periods(h, prev_end)
        prev = _count(prev_periods, logged, freezes, prev_start, prev_end)
        totals.done += counts.done
        totals.due += counts.due
        prev_totals.done += prev.done
        prev_totals.due += prev.due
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
                streak=None if h.streak_mode == "none" else _streak_line(h, periods, logged, freezes, archived, start),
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
