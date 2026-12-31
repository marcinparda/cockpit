"""Async SQLAlchemy repository for the year goals service.

No business logic — pure DB query layer.
"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.year_goals.models import GoalCategory, GoalMonth, YearGoal


async def list_categories(db: AsyncSession, user_id: UUID) -> Sequence[GoalCategory]:
    result = await db.execute(select(GoalCategory).where(GoalCategory.user_id == user_id).order_by(GoalCategory.name))
    return result.scalars().all()


async def get_category(db: AsyncSession, category_id: UUID, user_id: UUID) -> GoalCategory | None:
    result = await db.execute(
        select(GoalCategory).where(GoalCategory.id == category_id, GoalCategory.user_id == user_id)
    )
    return result.scalars().first()


async def get_category_by_name(db: AsyncSession, user_id: UUID, name: str) -> GoalCategory | None:
    result = await db.execute(select(GoalCategory).where(GoalCategory.user_id == user_id, GoalCategory.name == name))
    return result.scalars().first()


async def create_category(db: AsyncSession, category: GoalCategory) -> GoalCategory:
    """Insert a category. A concurrent insert of the same name raises IntegrityError, after a rollback."""
    db.add(category)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise
    await db.refresh(category)
    return category


async def list_goals(db: AsyncSession, user_id: UUID, year: int) -> Sequence[YearGoal]:
    result = await db.execute(
        select(YearGoal).where(YearGoal.user_id == user_id, YearGoal.year == year).order_by(YearGoal.created_at)
    )
    return result.scalars().all()


async def list_years(db: AsyncSession, user_id: UUID) -> Sequence[int]:
    result = await db.execute(
        select(YearGoal.year).where(YearGoal.user_id == user_id).distinct().order_by(YearGoal.year.desc())
    )
    return result.scalars().all()


async def get_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> YearGoal | None:
    result = await db.execute(select(YearGoal).where(YearGoal.id == goal_id, YearGoal.user_id == user_id))
    return result.scalars().first()


async def create_goal(db: AsyncSession, goal: YearGoal) -> YearGoal:
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    return goal


async def create_goals(db: AsyncSession, goals: Sequence[YearGoal]) -> Sequence[YearGoal]:
    """Add all goals in one transaction: either every one is saved or none."""
    db.add_all(goals)
    await db.commit()
    for goal in goals:
        await db.refresh(goal)
    return goals


async def update_goal(db: AsyncSession, goal: YearGoal) -> YearGoal:
    await db.commit()
    await db.refresh(goal)
    return goal


async def delete_goal(db: AsyncSession, goal: YearGoal) -> None:
    await db.delete(goal)
    await db.commit()


async def add_to_month(db: AsyncSession, goal: YearGoal, month: int, delta: float) -> YearGoal:
    """Add `delta` to the goal's amount for a month, never below zero, creating the month's record when missing.

    One statement, so that taps at the same time can't lose a count or insert the month twice.
    """
    await db.execute(
        insert(GoalMonth)
        .values(goal_id=goal.id, month=month, amount=max(0, delta))
        .on_conflict_do_update(
            index_elements=["goal_id", "month"],
            set_={"amount": func.greatest(0, GoalMonth.amount + delta), "updated_at": func.now()},
        )
    )
    await db.commit()
    await db.refresh(goal)
    return goal


async def set_month(db: AsyncSession, goal: YearGoal, month: int, amount: float, note: str | None) -> YearGoal:
    """Set the month's amount and note in place, creating the month's record when missing."""
    await db.execute(
        insert(GoalMonth)
        .values(goal_id=goal.id, month=month, amount=amount, note=note)
        .on_conflict_do_update(
            index_elements=["goal_id", "month"],
            set_={"amount": amount, "note": note, "updated_at": func.now()},
        )
    )
    await db.commit()
    await db.refresh(goal)
    return goal


async def clear_month(db: AsyncSession, goal: YearGoal, month: int) -> YearGoal:
    """Remove the month's record."""
    await db.execute(delete(GoalMonth).where(GoalMonth.goal_id == goal.id, GoalMonth.month == month))
    await db.commit()
    await db.refresh(goal)
    return goal
