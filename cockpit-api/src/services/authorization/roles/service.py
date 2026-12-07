"""Role management business logic."""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.services.authorization.roles import repository
from src.services.authorization.roles.models import UserRole
from src.services.users import service as users_service


async def get_user_roles_by_id(db: AsyncSession, user_id: UUID) -> Sequence[UserRole]:
    """Get a role by its ID."""
    user = await users_service.get_user_by_id(db, user_id)
    if not user or not user.role_id:
        return []

    role = await repository.get_role_by_id(db, UUID(str(user.role_id)))
    return [role] if role else []


async def get_role_by_id(db: AsyncSession, role_id: UUID) -> UserRole | None:
    """Get a role by its ID."""
    return await repository.get_role_by_id(db, role_id)


async def get_role_by_name(db: AsyncSession, role_name: str) -> UserRole | None:
    """Get a role by its name."""
    return await repository.get_role_by_name(db, role_name)


async def get_all_roles(db: AsyncSession) -> Sequence[UserRole]:
    """Get all roles."""
    return await repository.get_all_roles(db)
