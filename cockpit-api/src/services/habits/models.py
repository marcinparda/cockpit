"""ORM models for the habits service."""

from datetime import date, time
from typing import Optional
from uuid import UUID

import sqlalchemy as sa
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.common.models import BaseModel


class HabitCategory(BaseModel):
    """User-defined category for grouping habits."""

    __tablename__ = "habit_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_habit_categories_user_name"),
        Index("ix_habit_categories_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    color: Mapped[str | None] = mapped_column(String(7), nullable=True, default=None)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Relationships
    habits: Mapped[list["Habit"]] = relationship(
        "Habit", back_populates="category", cascade="all, delete-orphan", init=False
    )


class Habit(BaseModel):
    """Core habit definition for a user."""

    __tablename__ = "habits"
    __table_args__ = (
        Index("ix_habits_user_id", "user_id"),
        Index("ix_habits_user_category", "user_id", "category_id"),
        Index("ix_habits_user_archived", "user_id", "is_archived"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    # Non-default required fields first (dataclass ordering requirement)
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    icon: Mapped[str] = mapped_column(String(50), nullable=False)
    type: Mapped[str] = mapped_column(
        sa.Enum("boolean", "numeric", "text", name="habit_type", create_type=False),
        nullable=False,
    )
    # Fields with defaults follow
    color: Mapped[str | None] = mapped_column(String(7), nullable=True, default=None)
    target_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    target_unit: Mapped[str | None] = mapped_column(String(20), nullable=True, default=None)
    streak_mode: Mapped[str] = mapped_column(
        sa.Enum("none", "soft", "hard", name="streak_mode_enum", create_type=False),
        nullable=False,
        default="soft",
    )
    category_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("habit_categories.id"),
        nullable=True,
        index=True,
        default=None,
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    archived_at: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    best_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Relationships
    category: Mapped[Optional["HabitCategory"]] = relationship("HabitCategory", back_populates="habits", init=False)
    entries: Mapped[list["HabitEntry"]] = relationship(
        "HabitEntry", back_populates="habit", cascade="all, delete-orphan", init=False
    )
    schedules: Mapped[list["HabitSchedule"]] = relationship(
        "HabitSchedule",
        back_populates="habit",
        cascade="all, delete-orphan",
        order_by="HabitSchedule.start_date",
        lazy="selectin",
        init=False,
    )

    @property
    def schedule_interval_days(self) -> int:
        """The current Schedule's N (the latest Schedule); 1 when there is none."""
        return self.schedules[-1].interval_days if self.schedules else 1

    @property
    def created_on(self) -> date | None:
        """The Habit's creation day: the first Schedule always starts on it."""
        return self.schedules[0].start_date if self.schedules else None


class HabitSchedule(BaseModel):
    """One "once every N days" rule of a Habit, in force from start_date until the next Schedule starts."""

    __tablename__ = "habit_schedules"
    __table_args__ = (
        UniqueConstraint("habit_id", "start_date", name="uq_habit_schedules_habit_start"),
        CheckConstraint("interval_days >= 1", name="ck_habit_schedules_interval_positive"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    habit_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("habits.id", ondelete="CASCADE"),
        nullable=False,
        init=False,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False)

    habit: Mapped["Habit"] = relationship("Habit", back_populates="schedules", init=False)


class HabitEntry(BaseModel):
    """A single logged entry for a habit on a given date."""

    __tablename__ = "habit_entries"
    __table_args__ = (
        UniqueConstraint("habit_id", "logged_at", name="uq_habit_entries_habit_date"),
        Index("ix_habit_entries_habit_logged_at", "habit_id", "logged_at"),
        Index("ix_habit_entries_user_logged_at", "user_id", "logged_at"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    habit_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("habits.id"),
        nullable=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    logged_at: Mapped[date] = mapped_column(Date, nullable=False)
    boolean_value: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)
    numeric_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    numeric_unit: Mapped[str | None] = mapped_column(String(20), nullable=True, default=None)
    text_value: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)

    # Relationships
    habit: Mapped["Habit"] = relationship("Habit", back_populates="entries", init=False)


class HabitStreakFreeze(BaseModel):
    """A Streak freeze: an inclusive date range during which the chosen Habits are neither due nor missed."""

    __tablename__ = "habit_streak_freezes"
    __table_args__ = (
        CheckConstraint("start_date <= end_date", name="ck_habit_streak_freezes_range"),
        Index("ix_habit_streak_freezes_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)

    habit_links: Mapped[list["HabitStreakFreezeHabit"]] = relationship(
        "HabitStreakFreezeHabit",
        back_populates="freeze",
        cascade="all, delete-orphan",
        lazy="selectin",
        init=False,
    )

    @property
    def habit_ids(self) -> list[UUID]:
        return [link.habit_id for link in self.habit_links]


class HabitStreakFreezeHabit(BaseModel):
    """One Habit named by a Streak freeze. Deleting the Habit or the freeze removes the row."""

    __tablename__ = "habit_streak_freeze_habits"
    __table_args__ = (
        UniqueConstraint("freeze_id", "habit_id", name="uq_habit_streak_freeze_habits_freeze_habit"),
        Index("ix_habit_streak_freeze_habits_habit_id", "habit_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    freeze_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("habit_streak_freezes.id", ondelete="CASCADE"),
        nullable=False,
        init=False,
    )
    habit_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("habits.id", ondelete="CASCADE"),
        nullable=False,
    )

    freeze: Mapped["HabitStreakFreeze"] = relationship("HabitStreakFreeze", back_populates="habit_links", init=False)


class UserHabitSettings(BaseModel):
    """Per-user settings for the habits feature."""

    __tablename__ = "user_habit_settings"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id"),
        nullable=False,
        unique=True,
    )
    push_subscription: Mapped[dict | None] = mapped_column(JSONB, nullable=True, default=None)
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reminder_time: Mapped[time | None] = mapped_column(Time, nullable=True, default=None)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    last_reminder_sent_on: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)


class PresetHabit(BaseModel):
    """System-defined preset habit templates."""

    __tablename__ = "preset_habits"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    # Non-default required fields first (dataclass ordering requirement)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    icon: Mapped[str] = mapped_column(String(50), nullable=False)
    type: Mapped[str] = mapped_column(
        sa.Enum("boolean", "numeric", "text", name="habit_type", create_type=False),
        nullable=False,
    )
    category_key: Mapped[str] = mapped_column(String(50), nullable=False)
    # Fields with defaults follow
    color: Mapped[str | None] = mapped_column(String(7), nullable=True, default=None)
    default_interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    default_target_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    default_target_unit: Mapped[str | None] = mapped_column(String(20), nullable=True, default=None)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
