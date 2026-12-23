"""HTTP router for the dashboard service: the Tile catalog and the caller's Favorite tiles.

Listing needs `dashboard` + `read`, changing favorites `dashboard` + `update`; visibility and favorites are scoped
to the caller.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.services.authorization.permissions.dependencies import require_permission
from src.services.authorization.permissions.enums import Actions, Features
from src.services.dashboard import service
from src.services.dashboard.schemas import TileResponse
from src.services.users.models import User

router = APIRouter()


@router.get("/tiles", response_model=list[TileResponse])
async def list_tiles(
    current_user: User = Depends(require_permission(Features.DASHBOARD, Actions.READ)),
    db: AsyncSession = Depends(get_db),
) -> list[TileResponse]:
    """Tiles visible to the caller, Favorite tiles first, then catalog order."""
    return await service.list_tiles(db, current_user)


@router.put("/tiles/{key}/favorite", status_code=status.HTTP_204_NO_CONTENT)
async def add_favorite(
    key: str,
    current_user: User = Depends(require_permission(Features.DASHBOARD, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Mark a Tile as the caller's favorite. Idempotent; 404 if the Tile is unknown or not visible."""
    await service.add_favorite(db, current_user, key)


@router.delete("/tiles/{key}/favorite", status_code=status.HTTP_204_NO_CONTENT)
async def remove_favorite(
    key: str,
    current_user: User = Depends(require_permission(Features.DASHBOARD, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Un-favorite a Tile for the caller. Idempotent; 404 if the Tile is unknown or not visible."""
    await service.remove_favorite(db, current_user, key)
