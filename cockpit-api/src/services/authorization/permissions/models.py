"""Permission system core models."""

from uuid import UUID

from sqlalchemy import ForeignKey, String, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.common.models import BaseModel
from src.services.authorization.user_permissions.models import UserPermission


class Action(BaseModel):
    """Action model for permission system."""

    __tablename__ = "actions"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"))
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    permissions: Mapped[list["Permission"]] = relationship("Permission", back_populates="action")


class Feature(BaseModel):
    """Feature model for permission system."""

    __tablename__ = "features"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"))
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)

    permissions: Mapped[list["Permission"]] = relationship("Permission", back_populates="feature")


class Permission(BaseModel):
    """Permission model linking features and actions."""

    __tablename__ = "permissions"

    id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"))
    feature_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("features.id"), nullable=False, index=True
    )
    action_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("actions.id"), nullable=False, index=True)

    # Relationships
    feature: Mapped["Feature"] = relationship("Feature", back_populates="permissions")
    action: Mapped["Action"] = relationship("Action", back_populates="permissions")
    users: Mapped[list["UserPermission"]] = relationship("UserPermission", back_populates="permission")
