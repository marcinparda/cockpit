"""Give tiles and favorite_tiles UUID primary keys

Revision ID: fb220b419c2a
Revises: 8a3c5e7b9d21
Create Date: 2026-12-19 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "fb220b419c2a"
down_revision: str | None = "8a3c5e7b9d21"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _id_column() -> sa.Column:
    return sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False)


def upgrade() -> None:
    op.drop_constraint("favorite_tiles_tile_key_fkey", "favorite_tiles", type_="foreignkey")

    op.drop_constraint("tiles_pkey", "tiles", type_="primary")
    op.add_column("tiles", _id_column())
    op.create_primary_key("tiles_pkey", "tiles", ["id"])
    op.create_unique_constraint("tiles_key_key", "tiles", ["key"])

    op.drop_constraint("favorite_tiles_pkey", "favorite_tiles", type_="primary")
    op.add_column("favorite_tiles", _id_column())
    op.create_primary_key("favorite_tiles_pkey", "favorite_tiles", ["id"])
    op.create_unique_constraint("uq_favorite_tiles_user_id_tile_key", "favorite_tiles", ["user_id", "tile_key"])

    op.create_foreign_key(
        "favorite_tiles_tile_key_fkey", "favorite_tiles", "tiles", ["tile_key"], ["key"], ondelete="CASCADE"
    )


def downgrade() -> None:
    op.drop_constraint("favorite_tiles_tile_key_fkey", "favorite_tiles", type_="foreignkey")

    op.drop_constraint("uq_favorite_tiles_user_id_tile_key", "favorite_tiles", type_="unique")
    op.drop_constraint("favorite_tiles_pkey", "favorite_tiles", type_="primary")
    op.drop_column("favorite_tiles", "id")
    op.create_primary_key("favorite_tiles_pkey", "favorite_tiles", ["user_id", "tile_key"])

    op.drop_constraint("tiles_key_key", "tiles", type_="unique")
    op.drop_constraint("tiles_pkey", "tiles", type_="primary")
    op.drop_column("tiles", "id")
    op.create_primary_key("tiles_pkey", "tiles", ["key"])

    op.create_foreign_key(
        "favorite_tiles_tile_key_fkey", "favorite_tiles", "tiles", ["tile_key"], ["key"], ondelete="CASCADE"
    )
