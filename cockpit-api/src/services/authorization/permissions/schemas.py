"""Permission system Pydantic schemas."""

from uuid import UUID

from pydantic import BaseModel, ConfigDict


class FeatureBase(BaseModel):
    """Base schema for features."""

    name: str


class Feature(FeatureBase):
    """Complete feature schema."""

    id: UUID

    model_config = ConfigDict(from_attributes=True)


class ActionBase(BaseModel):
    """Base schema for actions."""

    name: str


class Action(ActionBase):
    """Complete action schema."""

    id: UUID

    model_config = ConfigDict(from_attributes=True)


class PermissionBase(BaseModel):
    """Base schema for permissions."""

    feature_id: UUID
    action_id: UUID


class PermissionCreate(PermissionBase):
    """Schema for creating a permission."""


class Permission(PermissionBase):
    """Complete permission schema."""

    id: UUID
    feature: Feature | None = None
    action: Action | None = None

    model_config = ConfigDict(from_attributes=True)
