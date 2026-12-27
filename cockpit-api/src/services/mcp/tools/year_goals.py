from typing import Annotated, Any
from uuid import UUID

from fastapi import HTTPException
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from pydantic import Field, ValidationError

from src.core import database
from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp import permissions
from src.services.mcp.permissions import requires
from src.services.mcp.results import error_result
from src.services.year_goals import service
from src.services.year_goals.goal_types import Direction, GoalType, ValueFormat
from src.services.year_goals.schemas import DropGoal, GoalCategoryCreate, YearGoalCreate, YearGoalResponse

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DESTRUCTIVE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False)
DESTRUCTIVE_IDEMPOTENT = ToolAnnotations(
    readOnlyHint=False, destructiveHint=True, idempotentHint=True, openWorldHint=False
)

Month = Annotated[int, Field(ge=1, le=12, description="Month of the goal's year, 1 (January) to 12 (December)")]
ERROR_CODES = {404: "not_found", 409: "conflict", 422: "invalid_input"}


def _user_id() -> UUID:
    user_id = permissions.current_user_id()
    if user_id is None:  # @requires already failed closed; this keeps the type honest
        raise PermissionError("no user")
    return user_id


def _error(exc: HTTPException) -> Any:
    """An `isError` result the Agent can act on: the service's reason, with a code for its HTTP status."""
    return error_result(ERROR_CODES.get(exc.status_code, "invalid_input"), str(exc.detail))


def _invalid(exc: ValidationError, field: str | None = None) -> Any:
    """An `invalid_input` result saying which argument is wrong and why, e.g. `unit: String should have at most 20
    characters`. Rules across arguments (a missing target) have no argument; `field` names the one argument a whole
    schema stands for (a category's name is the `category` argument)."""
    reasons = []
    for error in exc.errors():
        message = str(error["msg"]).removeprefix("Value error, ")
        where = field or ".".join(str(part) for part in error["loc"])
        reasons.append(f"{where}: {message}" if where else message)
    return error_result("invalid_input", "; ".join(reasons))


def _goal(goal: YearGoalResponse) -> dict[str, Any]:
    return goal.model_dump(mode="json")


def register_year_goals_tools(mcp: FastMCP) -> None:
    @mcp.tool(annotations=READ)
    @requires(Features.YEAR_GOALS, Actions.READ)
    async def year_goals_list(year: Annotated[int, Field(ge=2000, le=2200)]) -> Any:
        """List the user's Year goals of one calendar year with their progress, without month details.

        Returns {goals: [...]}. Each goal has id, name, type (counter = yearly counter with a target to reach by
        December, monthly = a target for every month, average = a typed value per month judged against a target
        and a direction, steps = a list of named steps), target, unit, category_name, `total` and `achieved`
        (counters), `steps_done`/`steps_total`/`steps` with `done_month` (steps), `successful_months`,
        `missed_months` and `months_total` (monthly and average), `current_value`, `best_month`, `pace` (counters
        only: `expected` by now, `difference` negative when behind, `needed_per_month`), `dropped`, `drop_reason`,
        `no_progress` and `not_achieved`. Averages in duration and time of day are in minutes. Use a goal's id with
        the other year_goals_* tools; use year_goals_get for its months and notes.

        Args:
            year: The calendar year, e.g. 2026
        """
        async with database.async_session_maker() as db:
            goals = await service.list_goals(db, _user_id(), year)
        return {"goals": [{k: v for k, v in _goal(g).items() if k != "months"} for g in goals]}

    @mcp.tool(annotations=READ)
    @requires(Features.YEAR_GOALS, Actions.READ)
    async def year_goals_get(goal_id: UUID) -> Any:
        """Read one Year goal with everything year_goals_list shows plus its `months`: a list of
        {month, amount, note} for the months that hold a record (a month without a record is missing; for an average
        `amount` is the value typed). Fails with not_found for a goal that does not exist or is not the user's.

        Args:
            goal_id: Id of the goal, from year_goals_list
        """
        try:
            async with database.async_session_maker() as db:
                return _goal(await service.get_goal(db, goal_id, _user_id()))
        except HTTPException as exc:
            return _error(exc)

    @mcp.tool(annotations=DESTRUCTIVE)
    @requires(Features.YEAR_GOALS, Actions.UPDATE)
    async def year_goals_add_to_month(goal_id: UUID, month: Month, amount: Annotated[float, Field(gt=0)]) -> Any:
        """ADD an amount to what a month already holds (e.g. 3 films watched). Not idempotent: calling it twice adds
        twice. To make a month hold an exact value use year_goals_set_month instead.

        Works for yearly counters and monthly goals. Averages take a value, not an addition (use year_goals_set_month),
        and goals made of steps use year_goals_set_step. A month after the current one is refused. Returns the
        updated goal, as year_goals_get.

        Args:
            goal_id: Id of the goal, from year_goals_list
            month: Month of the goal's year, 1-12
            amount: What to add, above zero
        """
        try:
            async with database.async_session_maker() as db:
                return _goal(await service.add_to_month(db, goal_id, _user_id(), month, amount))
        except HTTPException as exc:
            return _error(exc)

    @mcp.tool(annotations=DESTRUCTIVE_IDEMPOTENT)
    @requires(Features.YEAR_GOALS, Actions.UPDATE)
    async def year_goals_set_month(
        goal_id: UUID,
        month: Month,
        amount: Annotated[float, Field(ge=0)] | None = None,
        note: str | None = None,
    ) -> Any:
        """SET a month's amount and/or note to exact values. Idempotent: repeating the call changes nothing. To add
        to what is there use year_goals_add_to_month instead.

        `amount` is the month's amount for a counter or monthly goal, or the value of an average (a plain number, or
        minutes for durations and times of day, e.g. 8:30 = 510). What you leave out stays as it was; an empty `note`
        clears the note. An average needs a value before it can hold a note. A month after the current one is
        refused. Returns the updated goal, as year_goals_get. Not for goals made of steps (use year_goals_set_step).

        Args:
            goal_id: Id of the goal, from year_goals_list
            month: Month of the goal's year, 1-12
            amount: The amount or value the month should hold (omit to keep it)
            note: A few words for the month (omit to keep it, empty to clear it)
        """
        try:
            async with database.async_session_maker() as db:
                return _goal(await service.update_month(db, goal_id, _user_id(), month, amount, note))
        except HTTPException as exc:
            return _error(exc)

    @mcp.tool(annotations=DESTRUCTIVE_IDEMPOTENT)
    @requires(Features.YEAR_GOALS, Actions.UPDATE)
    async def year_goals_set_step(goal_id: UUID, step_id: UUID, done: bool) -> Any:
        """Tick a step of a goal made of steps off (done true, remembered as done this month) or untick it (done
        false). Idempotent: ticking a step that is already done keeps its month. Get step ids from year_goals_get.
        Returns the updated goal, as year_goals_get.

        Args:
            goal_id: Id of the goal, from year_goals_list
            step_id: Id of the step, from the goal's `steps`
            done: true to tick it off, false to untick it
        """
        try:
            async with database.async_session_maker() as db:
                return _goal(await service.set_step_done(db, goal_id, step_id, _user_id(), done))
        except HTTPException as exc:
            return _error(exc)

    @mcp.tool(annotations=WRITE)
    @requires(Features.YEAR_GOALS, Actions.CREATE)
    async def year_goals_create(
        year: Annotated[int, Field(ge=2000, le=2200)],
        name: str,
        type: GoalType = "counter",
        target: float | None = None,
        direction: Direction | None = None,
        format: ValueFormat | None = None,
        unit: str | None = None,
        category: str | None = None,
        starting_amount: Annotated[float, Field(ge=0)] = 0,
        steps: list[str] | None = None,
    ) -> Any:
        """Create a new Year goal for one calendar year. Not idempotent: calling it twice makes two goals, so check
        year_goals_list first. Returns the new goal, as year_goals_get.

        Types: `counter` (a yearly counter, e.g. 30 films; `target` required, `starting_amount` counts towards its
        total without being shown in any month), `monthly` (a target for every month, e.g. 12 workouts), `average`
        (a value per month judged against `target` with `direction` at_least or at_most, in `format` number,
        duration or time; durations and times of day are minutes, e.g. 1h = 60, 8:30 = 510) and `steps` (named
        `steps` ticked off one by one, no target; a one-off goal is a list with one step). The goal starts in the
        current month of the current year, in January of any other year.

        Args:
            year: The calendar year, e.g. 2026
            name: The goal's name, e.g. "30 films in a year"
            type: counter, monthly, average or steps
            target: The number to reach (counter, monthly) or the value to judge months by (average)
            direction: at_least or at_most, for an average
            format: number, duration or time, for an average
            unit: A short unit shown with amounts, e.g. "films"
            category: The category's name; one of that name is reused, or created when the user has none
            starting_amount: Progress made before any month, for a yearly counter only
            steps: The steps' names, in order, for a goal made of steps
        """
        try:
            data = YearGoalCreate(
                year=year,
                name=name,
                type=type,
                target=target,
                direction=direction,
                format=format,
                unit=unit,
                starting_amount=starting_amount,
                steps=steps or [],
            )
        except ValidationError as exc:
            return _invalid(exc)
        try:
            category_data = None if category is None else GoalCategoryCreate(name=category)
        except ValidationError as exc:
            return _invalid(exc, field="category")
        try:
            async with database.async_session_maker() as db:
                if category_data is not None:
                    data.category_id = (await service.category_named(db, _user_id(), category_data)).id
                return _goal(await service.create_goal(db, _user_id(), data))
        except HTTPException as exc:
            return _error(exc)

    @mcp.tool(annotations=DESTRUCTIVE_IDEMPOTENT)
    @requires(Features.YEAR_GOALS, Actions.UPDATE)
    async def year_goals_drop(goal_id: UUID, reason: Annotated[str, Field(max_length=500)] | None = None) -> Any:
        """Drop a goal the user gave up on, with an optional reason. It keeps its months and steps but no longer asks
        for attention and has no Pace. Returns the updated goal, as year_goals_get.

        Args:
            goal_id: Id of the goal, from year_goals_list
            reason: A few words on why, e.g. "stopped looking" (omit for none)
        """
        try:
            async with database.async_session_maker() as db:
                return _goal(await service.drop_goal(db, goal_id, _user_id(), DropGoal(reason=reason)))
        except HTTPException as exc:
            return _error(exc)
