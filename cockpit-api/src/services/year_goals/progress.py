"""Derived values of a yearly counter. Pure logic: the API is the one place that works them out."""

from datetime import date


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


def best_month(months: list[tuple[int, float]]) -> int | None:
    """The month with the largest amount; the earlier one wins a tie. None when no month has progress."""
    best: tuple[int, float] | None = None
    for month, amount in sorted(months):
        if amount > 0 and (best is None or amount > best[1]):
            best = (month, amount)
    return best[0] if best else None


MINUTES_PER_DAY = 1440


def deviation(fmt: str | None, value: float, target: float) -> float:
    """How far a value is above the target (below is negative).

    A time of day is compared on the clock face, so that for a target of 0:00 falling asleep at 23:50 (-10) is
    earlier than at 0:26 (+26).
    """
    if fmt == "time":
        return (value - target + MINUTES_PER_DAY / 2) % MINUTES_PER_DAY - MINUTES_PER_DAY / 2
    return value - target


def month_succeeds(goal_type: str, direction: str | None, fmt: str | None, value: float, target: float) -> bool:
    """A month succeeds when its value meets the target. A month without a record never gets here."""
    if goal_type == "monthly":
        return value >= target
    gap = deviation(fmt, value, target)
    return gap >= 0 if direction == "at_least" else gap <= 0


def successful_months(
    goal_type: str, direction: str | None, fmt: str | None, target: float, months: list[tuple[int, float]]
) -> int:
    return sum(1 for _, value in months if month_succeeds(goal_type, direction, fmt, value, target))


def missed_months(
    goal_type: str,
    direction: str | None,
    fmt: str | None,
    target: float,
    months: list[tuple[int, float]],
    year: int,
    first_month: int,
    today: date,
) -> int:
    """Months that are over without succeeding. The current month isn't one while it lasts."""
    if year > today.year:
        return 0
    last_over = 12 if year < today.year else today.month - 1
    values = dict(months)
    return sum(
        1
        for month in range(first_month, last_over + 1)
        if month not in values or not month_succeeds(goal_type, direction, fmt, values[month], target)
    )


def best_average_month(
    direction: str | None, fmt: str | None, target: float, months: list[tuple[int, float]]
) -> int | None:
    """The month closest to the best side of the target: the lowest for "at most", the highest for "at least"."""
    best: tuple[int, float] | None = None
    for month, value in sorted(months):
        gap = deviation(fmt, value, target)
        score = gap if direction == "at_least" else -gap
        if best is None or score > best[1]:
            best = (month, score)
    return best[0] if best else None
