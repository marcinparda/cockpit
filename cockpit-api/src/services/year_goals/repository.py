"""Async SQLAlchemy repository for the year goals service.

No business logic — pure DB query layer.
"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import select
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
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category


async def list_goals(db: AsyncSession, user_id: UUID, year: int) -> Sequence[YearGoal]:
    result = await db.execute(
        select(YearGoal).where(YearGoal.user_id == user_id, YearGoal.year == year).order_by(YearGoal.created_at)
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


async def update_goal(db: AsyncSession, goal: YearGoal) -> YearGoal:
    await db.commit()
    await db.refresh(goal)
    return goal


async def delete_goal(db: AsyncSession, goal: YearGoal) -> None:
    await db.delete(goal)
    await db.commit()


async def set_month_amount(db: AsyncSession, goal: YearGoal, month: int, amount: float) -> YearGoal:
    """Set the goal's amount for a month, creating the month's record when there is none."""
    record = next((m for m in goal.months if m.month == month), None)
    if record is None:
        goal.months.append(GoalMonth(month=month, amount=amount))
    else:
        record.amount = amount
    await db.commit()
    await db.refresh(goal)
    return goal
