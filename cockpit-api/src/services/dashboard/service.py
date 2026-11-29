"""Business logic for the dashboard Tile catalog and Favorite tiles."""

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.services.authorization.user_permissions import service as user_permissions_service
from src.services.dashboard import repository
from src.services.dashboard.models import Tile
from src.services.dashboard.schemas import TileResponse
from src.services.users.models import User


def tile_url(key: str) -> str:
    """The Tile's URL from the `TILE_URLS` setting."""
    try:
        return settings.TILE_URLS[key]
    except KeyError:
        raise RuntimeError(f"Tile '{key}' has no URL in the TILE_URLS setting") from None


def _is_visible(tile: Tile, role_id: UUID, permission_ids: set[UUID]) -> bool:
    if tile.permission_id is not None and tile.permission_id not in permission_ids:
        return False
    if tile.required_role_id is not None and tile.required_role_id != role_id:
        return False
    return True


async def _permission_ids(db: AsyncSession, user: User) -> set[UUID]:
    permissions = await user_permissions_service.get_user_permissions(db, UUID(str(user.id)))
    return {p.id for p in permissions}


async def list_tiles(db: AsyncSession, user: User) -> list[TileResponse]:
    """Tiles visible to the User: Favorite tiles first, each group in catalog order."""
    permission_ids = await _permission_ids(db, user)
    tiles = [t for t in await repository.list_tiles(db) if _is_visible(t, user.role_id, permission_ids)]
    favorite_keys = await repository.list_favorite_tile_keys(db, UUID(str(user.id)))
    ordered = sorted(tiles, key=lambda t: (t.key not in favorite_keys, t.sort_order))
    return [
        TileResponse(
            key=t.key,
            name=t.name,
            description=t.description,
            icon=t.icon,
            url=tile_url(t.key),
            sort_order=t.sort_order,
            is_favorite=t.key in favorite_keys,
        )
        for t in ordered
    ]


async def _require_visible_tile(db: AsyncSession, user: User, key: str) -> None:
    tile = await repository.get_tile(db, key)
    if tile is None or not _is_visible(tile, user.role_id, await _permission_ids(db, user)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tile not found")


async def add_favorite(db: AsyncSession, user: User, key: str) -> None:
    """Mark a visible Tile as the User's favorite. Idempotent."""
    await _require_visible_tile(db, user, key)
    await repository.add_favorite(db, UUID(str(user.id)), key)


async def remove_favorite(db: AsyncSession, user: User, key: str) -> None:
    """Un-favorite a visible Tile. Idempotent."""
    await _require_visible_tile(db, user, key)
    await repository.remove_favorite(db, UUID(str(user.id)), key)
