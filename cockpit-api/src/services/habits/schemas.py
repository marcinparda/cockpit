"""Pydantic v2 request/response schemas for the habits service."""

from datetime import date, time
from typing import Optional
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator

# ---------------------------------------------------------------------------
# Category schemas
# ---------------------------------------------------------------------------


class HabitCategoryCreate(BaseModel):
    name: str
    color: str | None = None
    sort_order: int = 0


class HabitCategoryResponse(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    color: str | None = None
    sort_order: int

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Habit schemas
# ---------------------------------------------------------------------------


class HabitCreate(BaseModel):
    name: str
    icon: str
    type: str  # boolean | numeric | text
    color: str | None = None
    schedule_interval_days: int = Field(default=1, ge=1)
    target_value: float | None = None
    target_unit: str | None = None
    streak_mode: str = "soft"
    category_id: UUID | None = None
    sort_order: int = 0


class HabitUpdate(BaseModel):
    name: str | None = None
    icon: str | None = None
    color: str | None = None
    schedule_interval_days: int | None = Field(default=None, ge=1)
    target_value: float | None = None
    target_unit: str | None = None
    streak_mode: str | None = None
    category_id: UUID | None = None
    is_archived: bool | None = None
    sort_order: int | None = None


class HabitScheduleResponse(BaseModel):
    start_date: date
    interval_days: int

    model_config = {"from_attributes": True}


class HabitResponse(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    icon: str
    type: str
    color: str | None = None
    schedule_interval_days: int
    created_on: date | None = None
    schedules: list["HabitScheduleResponse"] = []
    target_value: float | None = None
    target_unit: str | None = None
    streak_mode: str
    category_id: UUID | None = None
    is_archived: bool
    archived_at: date | None = None
    sort_order: int
    best_streak: int
    current_streak: int = 0
    category_name: str | None = None
    today_entry: Optional["HabitEntryResponse"] = None

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Entry schemas
# ---------------------------------------------------------------------------


class HabitEntryCreate(BaseModel):
    logged_at: date
    boolean_value: bool | None = None
    numeric_value: float | None = None
    numeric_unit: str | None = None
    text_value: str | None = None


class HabitEntryResponse(BaseModel):
    id: UUID
    habit_id: UUID
    user_id: UUID
    logged_at: date
    boolean_value: bool | None = None
    numeric_value: float | None = None
    numeric_unit: str | None = None
    text_value: str | None = None

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Streak schemas
# ---------------------------------------------------------------------------


class StreakResponse(BaseModel):
    current_streak: int
    best_streak: int
    last_period_completed: bool


# ---------------------------------------------------------------------------
# Settings schemas
# ---------------------------------------------------------------------------


class UserHabitSettingsUpdate(BaseModel):
    push_subscription: dict | None = None
    notifications_enabled: bool | None = None
    reminder_time: time | None = None
    timezone: str | None = None

    @field_validator("timezone")
    @classmethod
    def _validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Unknown IANA timezone: {value}") from exc
        return value


class UserHabitSettingsResponse(BaseModel):
    id: UUID
    user_id: UUID
    push_subscription: dict | None = None
    notifications_enabled: bool
    reminder_time: time | None = None
    timezone: str | None = None

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# VAPID schema
# ---------------------------------------------------------------------------


class VapidPublicKeyResponse(BaseModel):
    public_key: str


# ---------------------------------------------------------------------------
# Streak freeze schema
# ---------------------------------------------------------------------------


MAX_FREEZE_DAYS = 3660


class HabitStreakFreezeCreate(BaseModel):
    """A Streak freeze: an inclusive date range, one or more Habits and an optional reason."""

    start_date: date
    end_date: date
    habit_ids: list[UUID] = Field(min_length=1)
    reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _validate_range(self) -> "HabitStreakFreezeCreate":
        if self.end_date < self.start_date:
            raise ValueError("end_date must not be before start_date")
        if (self.end_date - self.start_date).days + 1 > MAX_FREEZE_DAYS:
            raise ValueError(f"A freeze may cover at most {MAX_FREEZE_DAYS} days")
        return self


class HabitStreakFreezeResponse(BaseModel):
    id: UUID
    start_date: date
    end_date: date
    habit_ids: list[UUID]
    reason: str | None = None

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Preset schema
# ---------------------------------------------------------------------------


class PresetHabitResponse(BaseModel):
    id: UUID
    name: str
    icon: str
    type: str
    category_key: str
    color: str | None = None
    default_interval_days: int
    default_target_value: float | None = None
    default_target_unit: str | None = None
    sort_order: int

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Habit report schemas
# ---------------------------------------------------------------------------


class ReportStreakLine(BaseModel):
    """Streak at the end of the Report period, the best run within it and the runs it broke."""

    current: int
    best: int
    broken: list[int]
    frozen: int = 0


class ReportSummary(BaseModel):
    done: int
    due: int
    rate: float | None = None
    previous_rate: float | None = None
    change_pp: int | None = None
    perfect_days: int


class ReportHabitRow(BaseModel):
    habit_id: UUID
    name: str
    icon: str
    color: str | None = None
    done: int
    due: int
    rate: float | None = None
    previous_due: int
    change: int | None = None
    is_new: bool
    streak: ReportStreakLine | None = None


class ReportNumbersRow(BaseModel):
    habit_id: UUID
    name: str
    icon: str
    unit: str | None = None
    total: float
    average: float | None = None
    days_at_target: int | None = None


class ReportJournalEntry(BaseModel):
    date: date
    text: str


class ReportJournalBlock(BaseModel):
    habit_id: UUID
    name: str
    icon: str
    entries: list[ReportJournalEntry]


class HabitReportResponse(BaseModel):
    from_date: date
    to_date: date
    previous_from_date: date
    previous_to_date: date
    summary: ReportSummary
    habits: list[ReportHabitRow]
    numbers: list[ReportNumbersRow]
    journal: list[ReportJournalBlock]
