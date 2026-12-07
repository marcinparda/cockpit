"""Create tiles and favorite_tiles tables for the Dashboard

Revision ID: a7b8c9d0e1f2
Revises: e5f6a7b8c9d0
Create Date: 2026-11-29 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "a7b8c9d0e1f2"
down_revision: Union[str, None] = "e5f6a7b8c9d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "tiles",
        sa.Column("key", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("icon", sa.String(length=50), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.Column("permission_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("required_role_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["permission_id"], ["permissions.id"]),
        sa.ForeignKeyConstraint(["required_role_id"], ["user_roles.id"]),
        sa.PrimaryKeyConstraint("key"),
    )
    op.create_index("ix_tiles_permission_id", "tiles", ["permission_id"])
    op.create_index("ix_tiles_required_role_id", "tiles", ["required_role_id"])

    op.create_table(
        "favorite_tiles",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("tile_key", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["tile_key"], ["tiles.key"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "tile_key"),
    )
    op.create_index("ix_favorite_tiles_tile_key", "favorite_tiles", ["tile_key"])


def downgrade() -> None:
    op.drop_index("ix_favorite_tiles_tile_key", table_name="favorite_tiles")
    op.drop_table("favorite_tiles")
    op.drop_index("ix_tiles_required_role_id", table_name="tiles")
    op.drop_index("ix_tiles_permission_id", table_name="tiles")
    op.drop_table("tiles")
