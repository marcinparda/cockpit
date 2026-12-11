"""Role-related Pydantic schemas."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict


class UserRoleBase(BaseModel):
    """Base schema for user roles."""

    name: str
    description: str | None = None


class UserRoleCreate(UserRoleBase):
    """Schema for creating a user role."""


class UserRoleUpdate(BaseModel):
    """Schema for updating a user role."""

    name: str | None = None
    description: str | None = None


class UserRole(UserRoleBase):
    """Complete user role schema."""

    id: UUID

    model_config = ConfigDict(from_attributes=True)
