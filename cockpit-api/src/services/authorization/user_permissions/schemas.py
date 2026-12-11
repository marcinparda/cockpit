"""User permission Pydantic schemas."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict

from src.services.authorization.permissions.schemas import Permission


class UserPermissionBase(BaseModel):
    """Base schema for user permissions."""

    user_id: UUID
    permission_id: UUID


class UserPermissionCreate(UserPermissionBase):
    """Schema for creating a user permission."""


class UserPermissionUpdate(BaseModel):
    """Schema for updating a user permission."""

    permission_id: UUID | None = None


class UserPermission(UserPermissionBase):
    """Complete user permission schema."""

    id: UUID
    permission: Permission | None = None

    model_config = ConfigDict(from_attributes=True)
