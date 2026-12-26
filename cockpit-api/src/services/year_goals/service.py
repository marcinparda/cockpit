"""Business logic for the year goals service."""

from collections.abc import Sequence
from typing import cast
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.year_goals import clock, progress, repository
from src.services.year_goals.models import GoalCategory, YearGoal
from src.services.year_goals.schemas import (
    Direction,
    GoalCategoryCreate,
    GoalType,
    MonthAmount,
    MonthChange,
    ValueFormat,
    YearGoalCreate,
    YearGoalResponse,
    YearGoalUpdate,
    check_target,
)


def _to_response(goal: YearGoal) -> YearGoalResponse:
    if goal.type != "counter":
        return _to_periodic_response(goal)
    amounts = [m.amount for m in goal.months]
    total = progress.total(goal.starting_amount, amounts)
    return YearGoalResponse(
        id=goal.id,
        year=goal.year,
        name=goal.name,
        type="counter",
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


def _to_periodic_response(goal: YearGoal) -> YearGoalResponse:
    """A monthly goal or an average: never achieved as a whole, it counts its successful months."""
    today = clock.today()
    months = [(m.month, m.amount) for m in goal.months]
    # Records before the start month (a corrected past month) are no part of "7 of 12".
    counted = [(month, value) for month, value in months if month >= goal.start_month]
    args = (goal.type, goal.direction, goal.format, goal.target)
    current = next((v for m, v in months if m == progress.progress_month(goal.year, today)), None)
    best = (
        progress.best_month(months)
        if goal.type == "monthly"
        else progress.best_average_month(goal.direction, goal.format, goal.target, months)
    )
    return YearGoalResponse(
        id=goal.id,
        year=goal.year,
        name=goal.name,
        type=cast(GoalType, goal.type),
        target=goal.target,
        direction=cast(Direction | None, goal.direction),
        format=cast(ValueFormat | None, goal.format),
        unit=goal.unit,
        category_id=goal.category_id,
        category_name=goal.category.name if goal.category else None,
        starting_amount=goal.starting_amount,
        start_month=goal.start_month,
        months=[MonthAmount.model_validate(m) for m in goal.months],
        total=None,
        achieved=False,
        best_month=best,
        current_value=current,
        successful_months=progress.successful_months(*args, counted),
        missed_months=progress.missed_months(*args, months, goal.year, goal.start_month, today),
        months_total=13 - goal.start_month,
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
        type=data.type,
        direction=data.direction,
        format=data.format,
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
    for field in ("name", "target", "starting_amount", "type"):
        if field in changes and changes[field] is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"{field} cannot be empty")
    _apply_type_rules(goal, changes)
    for field, value in changes.items():
        setattr(goal, field, value)
    return _to_response(await repository.update_goal(db, goal))


def _apply_type_rules(goal: YearGoal, changes: dict) -> None:
    """The type and the format of a goal with results are fixed; the fields of the final type must fit."""
    final_type = changes.get("type", goal.type)
    if goal.months and (final_type != goal.type or ("format" in changes and changes["format"] != goal.format)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="The type of a goal can't change once it has results"
        )
    if final_type == "average":
        direction = changes.get("direction", goal.direction)
        if direction is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An average needs a direction")
        changes["direction"] = direction
        changes["format"] = changes.get("format") or goal.format or "number"
        changes["starting_amount"] = 0
    else:
        changes["direction"] = None
        changes["format"] = None
        if final_type == "monthly":
            changes["starting_amount"] = 0
    try:
        check_target(final_type, changes["format"], changes.get("target", goal.target))
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error


async def delete_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> None:
    await repository.delete_goal(db, await _require_goal(db, goal_id, user_id))


async def change_progress(db: AsyncSession, goal_id: UUID, user_id: UUID, delta: int) -> YearGoalResponse:
    """Add `delta` (+1, or -1 to undo) to the current month's amount; an amount never goes below zero."""
    goal = await _require_goal(db, goal_id, user_id)
    if goal.type == "average":
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An average takes a value, not +1")
    month = progress.progress_month(goal.year, clock.today())
    return _to_response(await repository.add_to_month(db, goal, month, delta))


def _check_average_value(goal: YearGoal, value: float) -> None:
    if goal.format == "time" and value >= progress.MINUTES_PER_DAY:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A time of day must be before 24:00"
        )


async def set_month(db: AsyncSession, goal_id: UUID, user_id: UUID, month: int, data: MonthChange) -> YearGoalResponse:
    """Replace what a month holds. No amount and no note clears the month. Future months are refused."""
    goal = await _require_goal(db, goal_id, user_id)
    if progress.is_future_month(goal.year, month, clock.today()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A future month can't be filled in"
        )
    if goal.type == "average" and data.amount is None and data.note is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An average needs a value")
    if goal.type == "average" and data.amount is not None:
        _check_average_value(goal, data.amount)
    if data.amount is None and data.note is None:
        return _to_response(await repository.clear_month(db, goal, month))
    return _to_response(await repository.set_month(db, goal, month, data.amount or 0, data.note))
