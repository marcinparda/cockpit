"""Role management endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.services.authentication.dependencies import get_current_user
from src.services.authorization.permissions.dependencies import require_admin_role
from src.services.authorization.roles import service as roles_service
from src.services.users.models import User

from .schemas import UserRole

router = APIRouter()


@router.get("/me", response_model=list[UserRole])
async def get_current_user_roles(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[UserRole]:
    """Get current user's roles as a list of role names (strings)."""
    user_roles = await roles_service.get_user_roles_by_id(db, UUID(str(current_user.id)))
    print(f"User roles: {user_roles}")
    return [UserRole.model_validate(role) for role in user_roles]


@router.get("/", response_model=list[UserRole])
async def list_all_roles(
    admin_user: User = Depends(require_admin_role), db: AsyncSession = Depends(get_db)
) -> list[UserRole]:
    """List all available user roles (admin only)."""
    all_roles = await roles_service.get_all_roles(db)
    return [UserRole.model_validate(role) for role in all_roles]
