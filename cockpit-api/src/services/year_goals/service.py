"""Business logic for the year goals service."""

from collections.abc import Sequence
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.year_goals import clock, progress, repository
from src.services.year_goals.models import GoalCategory, YearGoal
from src.services.year_goals.schemas import (
    GoalCategoryCreate,
    MonthAmount,
    MonthChange,
    YearGoalCreate,
    YearGoalResponse,
    YearGoalUpdate,
)


def _to_response(goal: YearGoal) -> YearGoalResponse:
    amounts = [m.amount for m in goal.months]
    total = progress.total(goal.starting_amount, amounts)
    return YearGoalResponse(
        id=goal.id,
        year=goal.year,
        name=goal.name,
        target=goal.target,
        unit=goal.unit,
        category_id=goal.category_id,
        category_name=goal.category.name if goal.category else None,
        starting_amount=goal.starting_amount,
        start_month=goal.start_month,
        months=[MonthAmount.model_validate(m) for m in goal.months],
        total=total,
        achieved=progress.is_achieved(total, goal.target),
        best_month=progress.best_month([(m.month, m.amount) for m in goal.months]),
    )


async def _require_category(db: AsyncSession, category_id: UUID, user_id: UUID) -> None:
    if await repository.get_category(db, category_id, user_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")


async def _require_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> YearGoal:
    goal = await repository.get_goal(db, goal_id, user_id)
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
    return goal


async def list_categories(db: AsyncSession, user_id: UUID) -> Sequence[GoalCategory]:
    return await repository.list_categories(db, user_id)


async def create_category(db: AsyncSession, user_id: UUID, data: GoalCategoryCreate) -> GoalCategory:
    if await repository.get_category_by_name(db, user_id, data.name) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category already exists")
    return await repository.create_category(db, GoalCategory(user_id=user_id, name=data.name))


async def list_goals(db: AsyncSession, user_id: UUID, year: int) -> list[YearGoalResponse]:
    return [_to_response(g) for g in await repository.list_goals(db, user_id, year)]


async def create_goal(db: AsyncSession, user_id: UUID, data: YearGoalCreate) -> YearGoalResponse:
    if data.category_id is not None:
        await _require_category(db, data.category_id, user_id)
    goal = YearGoal(
        user_id=user_id,
        year=data.year,
        name=data.name,
        target=data.target,
        start_month=progress.start_month(data.year, clock.today()),
        unit=data.unit,
        starting_amount=data.starting_amount,
        category_id=data.category_id,
    )
    return _to_response(await repository.create_goal(db, goal))


async def update_goal(db: AsyncSession, goal_id: UUID, user_id: UUID, data: YearGoalUpdate) -> YearGoalResponse:
    goal = await _require_goal(db, goal_id, user_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("category_id") is not None:
        await _require_category(db, changes["category_id"], user_id)
    for field in ("name", "target", "starting_amount"):
        if field in changes and changes[field] is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"{field} cannot be empty")
    for field, value in changes.items():
        setattr(goal, field, value)
    return _to_response(await repository.update_goal(db, goal))


async def delete_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> None:
    await repository.delete_goal(db, await _require_goal(db, goal_id, user_id))


async def change_progress(db: AsyncSession, goal_id: UUID, user_id: UUID, delta: int) -> YearGoalResponse:
    """Add `delta` (+1, or -1 to undo) to the current month's amount; an amount never goes below zero."""
    goal = await _require_goal(db, goal_id, user_id)
    month = progress.progress_month(goal.year, clock.today())
    return _to_response(await repository.add_to_month(db, goal, month, delta))


async def set_month(db: AsyncSession, goal_id: UUID, user_id: UUID, month: int, data: MonthChange) -> YearGoalResponse:
    """Replace what a month holds. No amount and no note clears the month. Future months are refused."""
    goal = await _require_goal(db, goal_id, user_id)
    if progress.is_future_month(goal.year, month, clock.today()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A future month can't be filled in"
        )
    if data.amount is None and data.note is None:
        return _to_response(await repository.clear_month(db, goal, month))
    return _to_response(await repository.set_month(db, goal, month, data.amount or 0, data.note))
