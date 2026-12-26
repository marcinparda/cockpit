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
