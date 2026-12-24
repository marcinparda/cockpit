"""Add the Meeple Tile to the Dashboard catalog

Meeple is open to every logged-in User, so the Tile has no Permission and no Role. The
Tile's URL comes from the `TILE_URLS` setting (key `meeple`): set it before deploying.

Revision ID: 1b7d9e4a6c20
Revises: 0a1044a7269d
Create Date: 2026-12-24 00:00:00.000000

"""

from collections.abc import Sequence
from datetime import datetime

import sqlalchemy as sa

from alembic import op

revision: str = "1b7d9e4a6c20"
down_revision: str | None = "0a1044a7269d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TILE = {
    "key": "meeple",
    "name": "Meeple",
    "icon": "dices",
    "description": "Helpers for board game nights: works offline on your phone.",
}


def upgrade() -> None:
    connection = op.get_bind()
    now = datetime.now()
    connection.execute(
        sa.text(
            "INSERT INTO tiles (key, name, description, icon, sort_order, permission_id,"
            " required_role_id, created_at, updated_at)"
            " VALUES (:key, :name, :description, :icon,"
            " (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tiles), NULL, NULL, :ca, :ua)"
        ),
        {**TILE, "ca": now, "ua": now},
    )


def downgrade() -> None:
    op.get_bind().execute(sa.text("DELETE FROM tiles WHERE key = :key"), {"key": TILE["key"]})
