"""HTTP router for the year goals service."""

from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.services.authorization.permissions.dependencies import require_permission
from src.services.authorization.permissions.enums import Actions, Features
from src.services.users.models import User
from src.services.year_goals import service
from src.services.year_goals.schemas import (
    DropGoal,
    GoalCategoryCreate,
    GoalCategoryResponse,
    GoalsCopy,
    MonthChange,
    ProgressChange,
    StepChange,
    StepCreate,
    StepOrder,
    YearGoalCreate,
    YearGoalResponse,
    YearGoalUpdate,
)

router = APIRouter()


@router.get("/year-goals/categories", response_model=list[GoalCategoryResponse])
async def list_categories(
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.READ)),
    db: AsyncSession = Depends(get_db),
) -> list[GoalCategoryResponse]:
    """List the User's goal categories."""
    categories = await service.list_categories(db, UUID(str(current_user.id)))
    return [GoalCategoryResponse.model_validate(c) for c in categories]


@router.post("/year-goals/categories", response_model=GoalCategoryResponse, status_code=status.HTTP_201_CREATED)
async def create_category(
    data: GoalCategoryCreate,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.CREATE)),
    db: AsyncSession = Depends(get_db),
) -> GoalCategoryResponse:
    """Create a goal category."""
    category = await service.create_category(db, UUID(str(current_user.id)), data)
    return GoalCategoryResponse.model_validate(category)


@router.get("/year-goals", response_model=list[YearGoalResponse])
async def list_goals(
    year: int = Query(..., ge=2000, le=2200),
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.READ)),
    db: AsyncSession = Depends(get_db),
) -> list[YearGoalResponse]:
    """The User's goals of a year, with totals and achieved state."""
    return await service.list_goals(db, UUID(str(current_user.id)), year)


@router.get("/year-goals/years", response_model=list[int])
async def list_years(
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.READ)),
    db: AsyncSession = Depends(get_db),
) -> list[int]:
    """The years in which the User has goals, latest first."""
    return await service.list_years(db, UUID(str(current_user.id)))


@router.post("/year-goals/copy", response_model=list[YearGoalResponse], status_code=status.HTTP_201_CREATED)
async def copy_goals(
    data: GoalsCopy,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.CREATE)),
    db: AsyncSession = Depends(get_db),
) -> list[YearGoalResponse]:
    """Copy chosen goals of an earlier year into another year, each with an optional new target."""
    return await service.copy_goals(db, UUID(str(current_user.id)), data)


@router.post("/year-goals", response_model=YearGoalResponse, status_code=status.HTTP_201_CREATED)
async def create_goal(
    data: YearGoalCreate,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.CREATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Add a yearly counter."""
    return await service.create_goal(db, UUID(str(current_user.id)), data)


@router.patch("/year-goals/{goal_id}", response_model=YearGoalResponse)
async def update_goal(
    goal_id: UUID,
    data: YearGoalUpdate,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Edit a goal."""
    return await service.update_goal(db, goal_id, UUID(str(current_user.id)), data)


@router.delete("/year-goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_goal(
    goal_id: UUID,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.DELETE)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a goal and its months."""
    await service.delete_goal(db, goal_id, UUID(str(current_user.id)))


@router.post("/year-goals/{goal_id}/drop", response_model=YearGoalResponse)
async def drop_goal(
    goal_id: UUID,
    data: DropGoal,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Drop a goal, with an optional reason. It keeps its history and has no Pace."""
    return await service.drop_goal(db, goal_id, UUID(str(current_user.id)), data)


@router.delete("/year-goals/{goal_id}/drop", response_model=YearGoalResponse)
async def take_back_goal(
    goal_id: UUID,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Take a dropped goal back."""
    return await service.take_back_goal(db, goal_id, UUID(str(current_user.id)))


@router.post("/year-goals/{goal_id}/progress", response_model=YearGoalResponse)
async def change_progress(
    goal_id: UUID,
    data: ProgressChange,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Add one to the current month's amount (delta 1), or take it back (delta -1)."""
    return await service.change_progress(db, goal_id, UUID(str(current_user.id)), data.delta)


@router.put("/year-goals/{goal_id}/months/{month}", response_model=YearGoalResponse)
async def set_month(
    goal_id: UUID,
    data: MonthChange,
    month: int = Path(..., ge=1, le=12),
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Set a month's amount and note (any past month; a future one is refused). No amount and no note clears it."""
    return await service.set_month(db, goal_id, UUID(str(current_user.id)), month, data)


@router.post("/year-goals/{goal_id}/steps", response_model=YearGoalResponse, status_code=status.HTTP_201_CREATED)
async def add_step(
    goal_id: UUID,
    data: StepCreate,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Add a step to a goal made of steps, at any time of the year."""
    return await service.add_step(db, goal_id, UUID(str(current_user.id)), data)


@router.put("/year-goals/{goal_id}/steps/order", response_model=YearGoalResponse)
async def reorder_steps(
    goal_id: UUID,
    data: StepOrder,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Put the steps in a new order: the body lists every step id once."""
    return await service.reorder_steps(db, goal_id, UUID(str(current_user.id)), data)


@router.patch("/year-goals/{goal_id}/steps/{step_id}", response_model=YearGoalResponse)
async def change_step(
    goal_id: UUID,
    step_id: UUID,
    data: StepChange,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Rename a step, tick it off (done), untick it (done false) or correct the month it was done in."""
    return await service.change_step(db, goal_id, step_id, UUID(str(current_user.id)), data)


@router.delete("/year-goals/{goal_id}/steps/{step_id}", response_model=YearGoalResponse)
async def remove_step(
    goal_id: UUID,
    step_id: UUID,
    current_user: User = Depends(require_permission(Features.YEAR_GOALS, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> YearGoalResponse:
    """Remove a step. The last step of a goal can't be removed."""
    return await service.remove_step(db, goal_id, step_id, UUID(str(current_user.id)))
