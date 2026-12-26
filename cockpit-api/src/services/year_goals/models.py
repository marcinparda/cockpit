"""ORM models for the year goals service."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.common.models import BaseModel
from src.services.year_goals.goal_types import Direction, GoalType, ValueFormat


class GoalCategory(BaseModel):
    """User-defined category for grouping Year goals."""

    __tablename__ = "year_goal_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_year_goal_categories_user_name"),
        Index("ix_year_goal_categories_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(50), nullable=False)


class YearGoal(BaseModel):
    """A goal of one User and one calendar year: a yearly counter, a monthly goal or an average."""

    __tablename__ = "year_goals"
    __table_args__ = (
        CheckConstraint("start_month BETWEEN 1 AND 12", name="ck_year_goals_start_month"),
        CheckConstraint("target >= 0", name="ck_year_goals_target_positive"),
        CheckConstraint("type IN ('counter', 'monthly', 'average', 'steps')", name="ck_year_goals_type"),
        CheckConstraint("direction IN ('at_least', 'at_most')", name="ck_year_goals_direction"),
        CheckConstraint("format IN ('number', 'duration', 'time')", name="ck_year_goals_format"),
        CheckConstraint("starting_amount >= 0", name="ck_year_goals_starting_amount"),
        Index("ix_year_goals_user_year", "user_id", "year"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    target: Mapped[float] = mapped_column(Float, nullable=False)
    start_month: Mapped[int] = mapped_column(Integer, nullable=False)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True, default=None)
    starting_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    category_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("year_goal_categories.id"),
        nullable=True,
        index=True,
        default=None,
    )
    type: Mapped[GoalType] = mapped_column(String(10), nullable=False, default="counter", server_default="counter")
    direction: Mapped[Direction | None] = mapped_column(String(10), nullable=True, default=None)
    format: Mapped[ValueFormat | None] = mapped_column(String(10), nullable=True, default=None)

    dropped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    drop_reason: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)

    category: Mapped[GoalCategory | None] = relationship("GoalCategory", lazy="joined", init=False)
    steps: Mapped[list["GoalStep"]] = relationship(
        "GoalStep",
        back_populates="goal",
        cascade="all, delete-orphan",
        order_by="GoalStep.position",
        lazy="selectin",
        init=False,
    )
    months: Mapped[list["GoalMonth"]] = relationship(
        "GoalMonth",
        back_populates="goal",
        cascade="all, delete-orphan",
        order_by="GoalMonth.month",
        lazy="selectin",
        init=False,
    )


class GoalMonth(BaseModel):
    """What a goal holds in one month (an amount, or an average's value): at most one record per goal and month."""

    __tablename__ = "year_goal_months"
    __table_args__ = (
        UniqueConstraint("goal_id", "month", name="uq_year_goal_months_goal_month"),
        CheckConstraint("month BETWEEN 1 AND 12", name="ck_year_goal_months_month"),
        CheckConstraint("amount >= 0", name="ck_year_goal_months_amount"),
    )

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    goal_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("year_goals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        init=False,
    )
    month: Mapped[int] = mapped_column(Integer, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)

    goal: Mapped[YearGoal] = relationship("YearGoal", back_populates="months", init=False)


class GoalStep(BaseModel):
    """A named step of a steps goal. Done in a month once ticked off; a one-off goal is a goal with one step."""

    __tablename__ = "year_goal_steps"
    __table_args__ = (CheckConstraint("done_month BETWEEN 1 AND 12", name="ck_year_goal_steps_done_month"),)

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    goal_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("year_goals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        init=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    done_month: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)

    goal: Mapped[YearGoal] = relationship("YearGoal", back_populates="steps", init=False)
