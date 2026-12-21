"""ORM models for the dashboard service: the Tile catalog and per-User Favorite tiles."""

from uuid import UUID

from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from src.common.models import BaseModel


class Tile(BaseModel):
    """A Dashboard Tile. Seeded and changed only by Alembic migrations.

    The URL is not stored here: dev and prod share migrations but need different
    URLs, so it comes from the `TILE_URLS` setting.
    """

    __tablename__ = "tiles"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"), init=False
    )
    key: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    icon: Mapped[str] = mapped_column(String(50), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    # Both null: visible to any authenticated User.
    permission_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("permissions.id"), nullable=True, index=True, default=None
    )
    required_role_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("user_roles.id"), nullable=True, index=True, default=None
    )


class FavoriteTile(BaseModel):
    """A Tile a User marked as favorite. Kept when the User loses access to the Tile."""

    __tablename__ = "favorite_tiles"

    __table_args__ = (UniqueConstraint("user_id", "tile_key", name="uq_favorite_tiles_user_id_tile_key"),)

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"), init=False
    )
    user_id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    tile_key: Mapped[str] = mapped_column(String(50), ForeignKey("tiles.key", ondelete="CASCADE"), index=True)
