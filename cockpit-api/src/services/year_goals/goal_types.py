"""What a Goal type allows and when its months succeed. Pure logic: the one place that holds the type rules."""

from dataclasses import dataclass
from typing import Literal

GoalType = Literal["counter", "monthly", "average"]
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
    if goal_type != "average":
        rules = GoalRules(goal_type, target)
    elif direction is None:
        raise ValueError("An average needs a direction: at least or at most")
    else:
        rules = GoalRules(goal_type, target, direction, value_format or "number")
    if rules.format == "time":
        check_value(rules, target)
    elif target <= 0:
        raise ValueError("Target must be more than 0")
    return rules


def check_value(rules: GoalRules, value: float) -> None:
    """A time of day is stored as minutes since midnight, so it must be on the clock. ValueError when it isn't."""
    if rules.format == "time" and not 0 <= value < MINUTES_PER_DAY:
        raise ValueError("A time of day must be between 0:00 and 23:59")


def has_starting_amount(goal_type: GoalType) -> bool:
    """Only a yearly counter adds up from a Starting amount."""
    return goal_type == "counter"
