"""What a Goal type allows and when its months succeed. Pure logic: the one place that holds the type rules."""

from dataclasses import dataclass
from typing import Literal

GoalType = Literal["counter", "monthly", "average", "steps"]
Direction = Literal["at_least", "at_most"]
ValueFormat = Literal["number", "duration", "time"]

MINUTES_PER_DAY = 1440


@dataclass(frozen=True)
class GoalRules:
    """The fields of a goal that decide which values fit it and when a month succeeds."""

    type: GoalType
    target: float
    direction: Direction | None = None
    format: ValueFormat | None = None

    def deviation(self, value: float) -> float:
        """How far a value is above the target (below is negative).

        A time of day is compared on the clock face, so that for a target of 0:00 falling asleep at 23:50 (-10) is
        earlier than at 0:26 (+26).
        """
        if self.format == "time":
            return (value - self.target + MINUTES_PER_DAY / 2) % MINUTES_PER_DAY - MINUTES_PER_DAY / 2
        return value - self.target

    def month_succeeds(self, value: float) -> bool:
        """A month succeeds when its value meets the target. A month without a record never gets here."""
        if self.direction == "at_most":
            return self.deviation(value) <= 0
        return self.deviation(value) >= 0


def fit_rules(
    goal_type: GoalType, target: float, direction: Direction | None, value_format: ValueFormat | None
) -> GoalRules:
    """The rules of a goal of this type, without the fields the type doesn't use. ValueError when they don't fit it."""
    if goal_type == "steps":
        return GoalRules(goal_type, 0)
    if goal_type != "average":
        rules = GoalRules(goal_type, target)
    elif direction is None:
        raise ValueError("An average needs a direction: at least or at most")
    else:
        rules = GoalRules(goal_type, target, direction, value_format or "number")
    if rules.format == "time":
        _check_time_of_day(target)
    elif target <= 0:
        raise ValueError("Target must be more than 0")
    return rules


def check_month(rules: GoalRules, value: float | None, note: str | None) -> None:
    """ValueError when a goal's month can't hold this: an average needs a value, a note alone isn't enough."""
    if rules.type == "average" and value is None and note is not None:
        raise ValueError("An average needs a value")
    if rules.format == "time" and value is not None:
        _check_time_of_day(value)


def _check_time_of_day(minutes: float) -> None:
    """A time of day is stored as minutes since midnight, so it must be on the clock."""
    if not 0 <= minutes < MINUTES_PER_DAY:
        raise ValueError("A time of day must be between 0:00 and 23:59")


def has_starting_amount(goal_type: GoalType) -> bool:
    """Only a yearly counter adds up from a Starting amount."""
    return goal_type == "counter"


def takes_plus_one(goal_type: GoalType) -> bool:
    """An average takes a typed value, not +1."""
    return goal_type != "average"


def has_months(goal_type: GoalType) -> bool:
    """Steps are ticked off, never filled in per month."""
    return goal_type != "steps"
