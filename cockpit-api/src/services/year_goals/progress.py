"""Derived values of a goal and its months. Pure logic: the API is the one place that works them out."""

import math
from dataclasses import dataclass
from datetime import date

from src.services.year_goals.goal_types import GoalRules


@dataclass(frozen=True)
class Pace:
    expected: float
    difference: float
    needed_per_month: float | None


def start_month(year: int, today: date) -> int:
    """The month a goal starts in: the current month in the current year, January otherwise."""
    return today.month if year == today.year else 1


def progress_month(year: int, today: date) -> int:
    """The month +1 changes: the current month; December for a past year, January for a later one."""
    if year == today.year:
        return today.month
    return 12 if year < today.year else 1


def total(starting_amount: float, month_amounts: list[float]) -> float:
    return starting_amount + sum(month_amounts)


def is_achieved(total_amount: float, target: float) -> bool:
    return total_amount >= target


def is_future_month(year: int, month: int, today: date) -> bool:
    """A month that hasn't begun yet: no results can be recorded for it."""
    return (year, month) > (today.year, today.month)


def successful_months(rules: GoalRules, months: list[tuple[int, float]]) -> int:
    return sum(1 for _, value in months if rules.month_succeeds(value))


def missed_months(rules: GoalRules, months: list[tuple[int, float]], year: int, first_month: int, today: date) -> int:
    """Months that are over without succeeding. The current month isn't one while it lasts."""
    if year > today.year:
        return 0
    last_over = 12 if year < today.year else today.month - 1
    values = dict(months)
    return sum(
        1
        for month in range(first_month, last_over + 1)
        if month not in values or not rules.month_succeeds(values[month])
    )


def best_month(rules: GoalRules, months: list[tuple[int, float]]) -> int | None:
    """The month furthest to the good side of the target; the earlier one wins a tie. None when there is none.

    That is the lowest value for "at most", the largest otherwise. Except in an average, a month at 0 has no progress.
    """
    best: tuple[int, float] | None = None
    for month, value in sorted(months):
        if rules.type != "average" and value <= 0:
            continue
        gap = rules.deviation(value)
        score = -gap if rules.direction == "at_most" else gap
        if best is None or score > best[1]:
            best = (month, score)
    return best[0] if best else None


def all_steps_done(done_months: list[int | None]) -> bool:
    """A goal made of steps is achieved when it has steps and every one is done."""
    return bool(done_months) and all(month is not None for month in done_months)


def _tenths_up(value: float) -> float:
    """Round up to one decimal: "enough" never falls short."""
    return math.ceil(round(value * 10, 6)) / 10


def pace(
    year: int, start: int, target: float, starting_amount: float, progress_made: float, today: date
) -> Pace | None:
    """Where a yearly counter should be by the end of this month, spreading the target (less the Starting amount)
    evenly from the start month to December, and how far the User is from it. None outside the current year.
    """
    if year != today.year or today.month < start:
        return None
    total_months = 13 - start
    expected = (target - starting_amount) * (today.month - start + 1) / total_months
    difference = round(progress_made - expected, 1)
    needed = None
    if difference < 0:
        needed = _tenths_up(max(0.0, target - starting_amount - progress_made) / (13 - today.month))
    return Pace(expected=round(expected, 1), difference=difference, needed_per_month=needed)


def has_progress(
    month_amounts: list[tuple[int, float]], steps_done: int, average: bool, starting_amount: float = 0
) -> bool:
    """Whether the goal moved in its year: a Starting amount above 0, a month amount above 0, a step done, or, for an
    average, any recorded value."""
    return starting_amount > 0 or steps_done > 0 or any(average or amount > 0 for _, amount in month_amounts)


def is_not_achieved(year: int, today: date, achieved: bool, dropped: bool) -> bool:
    """A goal of a past year that is neither achieved nor dropped."""
    return year < today.year and not achieved and not dropped
