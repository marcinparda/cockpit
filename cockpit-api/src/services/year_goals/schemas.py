"""Pydantic v2 request/response schemas for the year goals service."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from src.services.year_goals.progress import MINUTES_PER_DAY


class GoalCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        return value


class GoalCategoryResponse(BaseModel):
    id: UUID
    name: str

    model_config = {"from_attributes": True}


GoalType = Literal["counter", "monthly", "average"]
Direction = Literal["at_least", "at_most"]
ValueFormat = Literal["number", "duration", "time"]


def check_target(goal_type: str, fmt: str | None, target: float) -> None:
    """A target must be more than 0, except a time of day, which is minutes since midnight (0:00 is fine)."""
    if goal_type == "average" and fmt == "time":
        if not 0 <= target < MINUTES_PER_DAY:
            raise ValueError("A time of day must be between 0:00 and 23:59")
    elif target <= 0:
        raise ValueError("Target must be more than 0")


class YearGoalCreate(BaseModel):
    year: int = Field(ge=2000, le=2200)
    name: str = Field(min_length=1, max_length=100)
    type: GoalType = "counter"
    target: float
    direction: Direction | None = None
    format: ValueFormat | None = None
    unit: str | None = Field(default=None, max_length=20)
    category_id: UUID | None = None
    starting_amount: float = Field(default=0, ge=0)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        return value

    @model_validator(mode="after")
    def _type_fits_its_fields(self) -> "YearGoalCreate":
        if self.type == "average":
            if self.direction is None:
                raise ValueError("An average needs a direction: at least or at most")
            self.format = self.format or "number"
            if self.starting_amount:
                raise ValueError("An average has no starting amount")
        else:
            self.direction = None
            self.format = None
            if self.type == "monthly" and self.starting_amount:
                raise ValueError("A monthly goal has no starting amount")
        check_target(self.type, self.format, self.target)
        return self


class YearGoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    type: GoalType | None = None
    target: float | None = None
    direction: Direction | None = None
    format: ValueFormat | None = None
    unit: str | None = Field(default=None, max_length=20)
    category_id: UUID | None = None
    starting_amount: float | None = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        return value


class MonthAmount(BaseModel):
    month: int
    amount: float
    note: str | None = None

    model_config = {"from_attributes": True}


class YearGoalResponse(BaseModel):
    id: UUID
    year: int
    name: str
    type: GoalType = "counter"
    target: float
    direction: Direction | None = None
    format: ValueFormat | None = None
    unit: str | None = None
    category_id: UUID | None = None
    category_name: str | None = None
    starting_amount: float
    start_month: int
    months: list[MonthAmount]
    total: float | None = None
    achieved: bool
    best_month: int | None = None
    current_value: float | None = None
    successful_months: int | None = None
    missed_months: int | None = None
    months_total: int | None = None


class ProgressChange(BaseModel):
    """+1 adds one to the month's amount; -1 takes it back."""

    delta: Literal[1, -1]


class MonthChange(BaseModel):
    """What a month holds after saving: an amount (null clears it) and an optional note."""

    amount: float | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note")
    @classmethod
    def _blank_is_no_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None
