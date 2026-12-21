"""User permission management endpoints."""

from collections.abc import Sequence
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.services.authentication.dependencies import get_current_user
from src.services.authorization.permissions.schemas import Permission
from src.services.authorization.user_permissions import service as user_permissions_service
from src.services.users.models import User

router = APIRouter()


@router.get("/me", response_model=list[Permission])
async def get_current_user_permission(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> Sequence[Any]:  # ORM rows; response_model serialises them
    """Get current user's permissions."""
    return await user_permissions_service.get_user_permissions(db, UUID(str(current_user.id)))
