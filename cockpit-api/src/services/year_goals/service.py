"""Business logic for the year goals service."""

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.year_goals import clock, goal_types, progress, repository
from src.services.year_goals.goal_types import GoalRules
from src.services.year_goals.models import GoalCategory, GoalStep, YearGoal
from src.services.year_goals.schemas import (
    DropGoal,
    GoalCategoryCreate,
    GoalsCopy,
    MonthAmount,
    MonthChange,
    PaceResponse,
    StepChange,
    StepCreate,
    StepOrder,
    StepResponse,
    YearGoalCreate,
    YearGoalResponse,
    YearGoalUpdate,
)


def _rules(goal: YearGoal) -> GoalRules:
    return GoalRules(goal.type, goal.target, goal.direction, goal.format)


def _to_response(goal: YearGoal) -> YearGoalResponse:
    response = YearGoalResponse(
        id=goal.id,
        year=goal.year,
        name=goal.name,
        type=goal.type,
        target=goal.target,
        direction=goal.direction,
        format=goal.format,
        unit=goal.unit,
        category_id=goal.category_id,
        category_name=goal.category.name if goal.category else None,
        starting_amount=goal.starting_amount,
        start_month=goal.start_month,
        months=[MonthAmount.model_validate(m) for m in goal.months],
        achieved=False,
        dropped=goal.dropped_at is not None,
        drop_reason=goal.drop_reason,
    )
    months = [(m.month, m.amount) for m in goal.months]
    if goal.type == "steps":
        _add_step_results(response, goal)
    else:
        response.best_month = progress.best_month(_rules(goal), months)
        if goal.type == "counter":
            _add_counter_results(response, goal, months)
        else:
            _add_periodic_results(response, goal, months)
    _add_standing(response, goal, months)
    return response


def _add_standing(response: YearGoalResponse, goal: YearGoal, months: list[tuple[int, float]]) -> None:
    """Pace, the mark for no progress and the past year's "not achieved". A dropped goal has no Pace."""
    today = clock.today()
    if goal.year <= today.year:
        response.no_progress = not progress.has_progress(
            months, response.steps_done or 0, average=goal.type == "average", starting_amount=goal.starting_amount
        )
    response.not_achieved = goal.type in ("counter", "steps") and progress.is_not_achieved(
        goal.year, today, response.achieved, response.dropped
    )
    if goal.type != "counter" or response.achieved or response.dropped:
        return
    made = sum(amount for _, amount in months)
    pace = progress.pace(goal.year, goal.start_month, goal.target, goal.starting_amount, made, today)
    if pace is not None:
        response.pace = PaceResponse(
            expected=pace.expected, difference=pace.difference, needed_per_month=pace.needed_per_month
        )


def _add_step_results(response: YearGoalResponse, goal: YearGoal) -> None:
    """A goal made of steps is achieved when every step is done."""
    response.steps = [StepResponse.model_validate(step) for step in goal.steps]
    response.steps_total = len(goal.steps)
    response.steps_done = sum(1 for step in goal.steps if step.done_month is not None)
    response.achieved = progress.all_steps_done([step.done_month for step in goal.steps])


def _add_counter_results(response: YearGoalResponse, goal: YearGoal, months: list[tuple[int, float]]) -> None:
    total = progress.total(goal.starting_amount, [amount for _, amount in months])
    response.total = total
    response.achieved = progress.is_achieved(total, goal.target)


def _add_periodic_results(response: YearGoalResponse, goal: YearGoal, months: list[tuple[int, float]]) -> None:
    """A monthly goal or an average: never achieved as a whole, it counts its successful months."""
    today = clock.today()
    rules = _rules(goal)
    # Records before the start month (a corrected past month) are no part of "7 of 12".
    counted = [(month, value) for month, value in months if month >= goal.start_month]
    response.current_value = dict(months).get(progress.progress_month(goal.year, today))
    response.successful_months = progress.successful_months(rules, counted)
    response.missed_months = progress.missed_months(rules, months, goal.year, goal.start_month, today)
    response.months_total = 13 - goal.start_month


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
        raise _category_exists()
    try:
        return await _new_category(db, user_id, data)
    except IntegrityError as error:
        raise _category_exists() from error


def _category_exists() -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category already exists")


async def _new_category(db: AsyncSession, user_id: UUID, data: GoalCategoryCreate) -> GoalCategory:
    return await repository.create_category(db, GoalCategory(user_id=user_id, name=data.name))


async def category_named(db: AsyncSession, user_id: UUID, data: GoalCategoryCreate) -> GoalCategory:
    """The User's category of exactly that name, created when there is none yet."""
    category = await repository.get_category_by_name(db, user_id, data.name)
    if category is not None:
        return category
    try:
        return await _new_category(db, user_id, data)
    except IntegrityError:
        # A concurrent request created it first: use that one.
        winner = await repository.get_category_by_name(db, user_id, data.name)
        if winner is None:
            raise
        return winner


async def list_goals(db: AsyncSession, user_id: UUID, year: int) -> list[YearGoalResponse]:
    return [_to_response(g) for g in await repository.list_goals(db, user_id, year)]


async def create_goal(db: AsyncSession, user_id: UUID, data: YearGoalCreate) -> YearGoalResponse:
    if data.category_id is not None:
        await _require_category(db, data.category_id, user_id)
    goal = YearGoal(
        user_id=user_id,
        year=data.year,
        name=data.name,
        target=data.target or 0,
        type=data.type,
        direction=data.direction,
        format=data.format,
        start_month=progress.start_month(data.year, clock.today()),
        unit=data.unit,
        starting_amount=data.starting_amount,
        category_id=data.category_id,
    )
    goal.steps.extend(GoalStep(name=name, position=index) for index, name in enumerate(data.steps))
    return _to_response(await repository.create_goal(db, goal))


async def get_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> YearGoalResponse:
    """One of the User's goals, with its months, notes and derived values."""
    return _to_response(await _require_goal(db, goal_id, user_id))


async def list_years(db: AsyncSession, user_id: UUID) -> list[int]:
    """The years in which the User has goals, latest first."""
    return list(await repository.list_years(db, user_id))


async def copy_goals(db: AsyncSession, user_id: UUID, data: GoalsCopy) -> list[YearGoalResponse]:
    """Copy chosen goals of an earlier year into another year, adding to the goals it already has.

    Name, type, target, direction, format, unit, category and the names of steps are copied. Results, notes, ticks, the
    dropped state and the Starting amount are not. Nothing is saved when any goal can't be copied.
    """
    sources = {g.id: g for g in await repository.list_goals(db, user_id, data.from_year)}
    copies = []
    for chosen in data.goals:
        source = sources.get(chosen.goal_id)
        if source is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        try:
            rules = goal_types.fit_rules(
                source.type,
                source.target if chosen.target is None else chosen.target,
                source.direction,
                source.format,
            )
        except ValueError as error:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error
        goal = YearGoal(
            user_id=user_id,
            year=data.to_year,
            name=source.name,
            target=rules.target,
            type=source.type,
            direction=rules.direction,
            format=rules.format,
            start_month=progress.start_month(data.to_year, clock.today()),
            unit=source.unit,
            category_id=source.category_id,
        )
        goal.steps.extend(GoalStep(name=step.name, position=step.position) for step in source.steps)
        copies.append(goal)
    return [_to_response(g) for g in await repository.create_goals(db, copies)]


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
    if (final_type == "steps") != (goal.type == "steps"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A goal can't become, or stop being, steps")
    if final_type == "steps":
        changes.pop("target", None)
    if goal.months and (final_type != goal.type or ("format" in changes and changes["format"] != goal.format)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="The type of a goal can't change once it has results"
        )
    try:
        rules = goal_types.fit_rules(
            final_type,
            changes.get("target", goal.target),
            changes.get("direction", goal.direction),
            changes.get("format") or goal.format,
        )
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error
    changes["direction"] = rules.direction
    changes["format"] = rules.format
    if not goal_types.has_starting_amount(final_type):
        changes["starting_amount"] = 0


def _require_not_future(goal: YearGoal, month: int) -> None:
    if progress.is_future_month(goal.year, month, clock.today()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A future month can't be filled in"
        )


def _require_months(goal: YearGoal) -> None:
    if not goal_types.has_months(goal.type):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A goal made of steps is ticked off step by step"
        )


async def delete_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> None:
    await repository.delete_goal(db, await _require_goal(db, goal_id, user_id))


async def drop_goal(db: AsyncSession, goal_id: UUID, user_id: UUID, data: DropGoal) -> YearGoalResponse:
    """Drop a goal, with an optional reason. Its history stays."""
    goal = await _require_goal(db, goal_id, user_id)
    goal.dropped_at = datetime.now(UTC)
    goal.drop_reason = data.reason
    return _to_response(await repository.update_goal(db, goal))


async def take_back_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> YearGoalResponse:
    """Take a dropped goal back among the active ones."""
    goal = await _require_goal(db, goal_id, user_id)
    goal.dropped_at = None
    goal.drop_reason = None
    return _to_response(await repository.update_goal(db, goal))


async def change_progress(db: AsyncSession, goal_id: UUID, user_id: UUID, delta: int) -> YearGoalResponse:
    """Add `delta` (+1, or -1 to undo) to the current month's amount; an amount never goes below zero.

    A later year is refused: none of its months has begun.
    """
    goal = await _require_goal(db, goal_id, user_id)
    _require_months(goal)
    if not goal_types.takes_plus_one(goal.type):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An average takes a value, not +1")
    month = progress.progress_month(goal.year, clock.today())
    if progress.is_future_month(goal.year, month, clock.today()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A year that hasn't begun takes no progress"
        )
    return _to_response(await repository.add_to_month(db, goal, month, delta))


async def set_month(db: AsyncSession, goal_id: UUID, user_id: UUID, month: int, data: MonthChange) -> YearGoalResponse:
    """Replace what a month holds. No amount and no note clears the month. Future months are refused."""
    return await _set_month(db, await _require_goal(db, goal_id, user_id), month, data)


async def _set_month(db: AsyncSession, goal: YearGoal, month: int, data: MonthChange) -> YearGoalResponse:
    _require_months(goal)
    _require_not_future(goal, month)
    try:
        goal_types.check_month(_rules(goal), data.amount, data.note)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from error
    if data.amount is None and data.note is None:
        return _to_response(await repository.clear_month(db, goal, month))
    return _to_response(await repository.set_month(db, goal, month, data.amount or 0, data.note))


async def add_to_month(db: AsyncSession, goal_id: UUID, user_id: UUID, month: int, amount: float) -> YearGoalResponse:
    """Add `amount` (more than zero) to a month's amount. A future month is refused; an average takes a value instead."""
    goal = await _require_goal(db, goal_id, user_id)
    _require_months(goal)
    if not goal_types.takes_plus_one(goal.type):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An average takes a value, not an addition"
        )
    if amount <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Add an amount above zero; to lower a month, set it",
        )
    _require_not_future(goal, month)
    return _to_response(await repository.add_to_month(db, goal, month, amount))


async def update_month(
    db: AsyncSession, goal_id: UUID, user_id: UUID, month: int, amount: float | None, note: str | None
) -> YearGoalResponse:
    """Set a month's amount and/or note, keeping what is not given. A blank note clears the note."""
    goal = await _require_goal(db, goal_id, user_id)
    if amount is None and note is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Give an amount, a note or both")
    record = next((m for m in goal.months if m.month == month), None)
    if record is not None:
        amount = record.amount if amount is None else amount
        note = record.note if note is None else note
    return await _set_month(db, goal, month, MonthChange(amount=amount, note=note))


async def set_step_done(db: AsyncSession, goal_id: UUID, step_id: UUID, user_id: UUID, done: bool) -> YearGoalResponse:
    """Tick a step off (keeping the month it was already done in) or untick it."""
    return await change_step(db, goal_id, step_id, user_id, StepChange(done=done))


async def _require_steps_goal(db: AsyncSession, goal_id: UUID, user_id: UUID) -> YearGoal:
    goal = await _require_goal(db, goal_id, user_id)
    if goal.type != "steps":
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="This goal has no steps")
    return goal


def _require_step(goal: YearGoal, step_id: UUID) -> GoalStep:
    step = next((s for s in goal.steps if s.id == step_id), None)
    if step is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Step not found")
    return step


async def add_step(db: AsyncSession, goal_id: UUID, user_id: UUID, data: StepCreate) -> YearGoalResponse:
    """Append a step at any time of the year; a goal that was achieved stops being achieved."""
    goal = await _require_steps_goal(db, goal_id, user_id)
    goal.steps.append(GoalStep(name=data.name, position=len(goal.steps)))
    return _to_response(await repository.update_goal(db, goal))


async def change_step(
    db: AsyncSession, goal_id: UUID, step_id: UUID, user_id: UUID, data: StepChange
) -> YearGoalResponse:
    """Rename a step, tick it off (remembering the month), untick it or correct its month."""
    goal = await _require_steps_goal(db, goal_id, user_id)
    step = _require_step(goal, step_id)
    if data.done_month is not None and progress.is_future_month(goal.year, data.done_month, clock.today()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A step can't be done in a future month"
        )
    if data.done_month is not None and not data.done and step.done_month is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Tick the step off to give it a month"
        )
    if data.name is not None:
        step.name = data.name
    if data.done is False:
        step.done_month = None
    elif data.done_month is not None:
        step.done_month = data.done_month
    elif data.done and step.done_month is None:
        step.done_month = progress.progress_month(goal.year, clock.today())
    return _to_response(await repository.update_goal(db, goal))


async def remove_step(db: AsyncSession, goal_id: UUID, step_id: UUID, user_id: UUID) -> YearGoalResponse:
    """Remove a step; the last one stays, since a goal made of steps needs at least one."""
    goal = await _require_steps_goal(db, goal_id, user_id)
    step = _require_step(goal, step_id)
    if len(goal.steps) == 1:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="A goal made of steps needs at least one step"
        )
    goal.steps.remove(step)
    _renumber(goal)
    return _to_response(await repository.update_goal(db, goal))


async def reorder_steps(db: AsyncSession, goal_id: UUID, user_id: UUID, data: StepOrder) -> YearGoalResponse:
    goal = await _require_steps_goal(db, goal_id, user_id)
    by_id = {step.id: step for step in goal.steps}
    if len(data.step_ids) != len(by_id) or set(data.step_ids) != set(by_id):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="The order must list every step of the goal once"
        )
    goal.steps[:] = [by_id[step_id] for step_id in data.step_ids]
    _renumber(goal)
    return _to_response(await repository.update_goal(db, goal))


def _renumber(goal: YearGoal) -> None:
    for position, step in enumerate(goal.steps):
        step.position = position
