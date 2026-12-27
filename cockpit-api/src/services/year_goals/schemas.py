"""Pydantic v2 request/response schemas for the year goals service."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from src.services.year_goals.goal_types import Direction, GoalType, ValueFormat, fit_rules, has_starting_amount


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


def _clean_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Name must not be blank")
    return value


class YearGoalCreate(BaseModel):
    year: int = Field(ge=2000, le=2200)
    name: str = Field(min_length=1, max_length=100)
    type: GoalType = "counter"
    target: float | None = None
    direction: Direction | None = None
    format: ValueFormat | None = None
    unit: str | None = Field(default=None, max_length=20)
    category_id: UUID | None = None
    starting_amount: float = Field(default=0, ge=0)
    steps: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        return value

    @model_validator(mode="after")
    def _type_fits_its_fields(self) -> "YearGoalCreate":
        if self.type == "steps":
            self.steps = [_clean_name(step) for step in self.steps]
            if not self.steps:
                raise ValueError("A goal made of steps needs at least one step")
        elif self.steps:
            raise ValueError("Only a goal made of steps has steps")
        if self.target is None and self.type != "steps":
            raise ValueError("A target is required")
        rules = fit_rules(self.type, self.target or 0, self.direction, self.format)
        self.target = rules.target
        self.direction = rules.direction
        self.format = rules.format
        if self.starting_amount and not has_starting_amount(self.type):
            raise ValueError("Only a yearly counter has a starting amount")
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


class CopyGoal(BaseModel):
    """A goal to copy, with the target it should get in the new year (the old one when missing)."""

    goal_id: UUID
    target: float | None = None


class GoalsCopy(BaseModel):
    """Copy chosen goals of an earlier year into another year."""

    from_year: int = Field(ge=2000, le=2200)
    to_year: int = Field(ge=2000, le=2200)
    goals: list[CopyGoal] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def _into_another_year(self) -> "GoalsCopy":
        if self.from_year == self.to_year:
            raise ValueError("Goals are copied into another year")
        return self


class MonthAmount(BaseModel):
    month: int
    amount: float
    note: str | None = None

    model_config = {"from_attributes": True}


class StepResponse(BaseModel):
    id: UUID
    name: str
    done_month: int | None = None

    model_config = {"from_attributes": True}


class StepCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        return _clean_name(value)


class StepChange(BaseModel):
    """Rename a step, tick it off (`done`, in the current month unless `done_month` says otherwise) or untick it.

    `done_month` alone corrects the month of a step that is done.
    """

    name: str | None = Field(default=None, min_length=1, max_length=100)
    done: bool | None = None
    done_month: int | None = Field(default=None, ge=1, le=12)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        return None if value is None else _clean_name(value)

    @model_validator(mode="after")
    def _unticked_step_has_no_month(self) -> "StepChange":
        if self.done is False and self.done_month is not None:
            raise ValueError("An unticked step has no month")
        return self


class StepOrder(BaseModel):
    """Every step of the goal, in the new order."""

    step_ids: list[UUID]


class PaceResponse(BaseModel):
    """Where a yearly counter should be by the end of this month; `difference` is negative when behind."""

    expected: float
    difference: float
    needed_per_month: float | None = None


class DropGoal(BaseModel):
    """Drop a goal, with an optional reason."""

    reason: str | None = Field(default=None, max_length=500)

    @field_validator("reason")
    @classmethod
    def _blank_is_no_reason(cls, value: str | None) -> str | None:
        return None if value is None else value.strip() or None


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
    steps: list[StepResponse] = Field(default_factory=list)
    steps_done: int | None = None
    steps_total: int | None = None
    total: float | None = None
    achieved: bool
    best_month: int | None = None
    current_value: float | None = None
    successful_months: int | None = None
    missed_months: int | None = None
    months_total: int | None = None
    pace: PaceResponse | None = None
    dropped: bool = False
    drop_reason: str | None = None
    no_progress: bool = False
    not_achieved: bool = False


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
