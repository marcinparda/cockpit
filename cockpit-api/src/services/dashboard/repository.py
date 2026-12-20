"""Database queries for the dashboard service."""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.dashboard.models import FavoriteTile, Tile


async def list_tiles(db: AsyncSession) -> Sequence[Tile]:
    """All Tiles in catalog order."""
    result = await db.execute(select(Tile).order_by(Tile.sort_order))
    return result.scalars().all()


async def get_tile(db: AsyncSession, key: str) -> Tile | None:
    """A Tile by key, or None."""
    result = await db.execute(select(Tile).where(Tile.key == key))
    return result.scalar_one_or_none()


async def list_favorite_tile_keys(db: AsyncSession, user_id: UUID) -> set[str]:
    """Keys of the User's Favorite tiles, including Tiles the User can no longer see."""
    result = await db.execute(select(FavoriteTile.tile_key).where(FavoriteTile.user_id == user_id))
    return set(result.scalars().all())


async def add_favorite(db: AsyncSession, user_id: UUID, tile_key: str) -> None:
    """Mark a Tile as favorite; a no-op when it already is."""
    await db.execute(
        insert(FavoriteTile)
        .values(user_id=user_id, tile_key=tile_key)
        .on_conflict_do_nothing(index_elements=["user_id", "tile_key"])
    )
    await db.commit()


async def remove_favorite(db: AsyncSession, user_id: UUID, tile_key: str) -> None:
    """Un-favorite a Tile; a no-op when it is not a favorite."""
    await db.execute(delete(FavoriteTile).where(FavoriteTile.user_id == user_id, FavoriteTile.tile_key == tile_key))
    await db.commit()
