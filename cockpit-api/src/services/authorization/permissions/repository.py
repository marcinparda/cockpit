"""Permissions repository for database operations."""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.services.authorization.permissions.models import Action, Feature, Permission


async def get_feature_by_name(db: AsyncSession, feature_name: str) -> Feature | None:
    """Get a feature by its name."""
    result = await db.execute(select(Feature).where(Feature.name == feature_name))
    return result.scalars().first()


async def get_action_by_name(db: AsyncSession, action_name: str) -> Action | None:
    """Get an action by its name."""
    result = await db.execute(select(Action).where(Action.name == action_name))
    return result.scalars().first()


async def get_permission_by_feature_action(db: AsyncSession, feature_id: UUID, action_id: UUID) -> Permission | None:
    """Get a permission by feature and action IDs."""
    result = await db.execute(
        select(Permission).where(Permission.feature_id == feature_id, Permission.action_id == action_id)
    )
    return result.scalars().first()


async def get_all_permissions(db: AsyncSession) -> Sequence[Permission]:
    """Get all permissions."""
    result = await db.execute(
        select(Permission).options(selectinload(Permission.feature), selectinload(Permission.action))
    )
    return result.scalars().all()
