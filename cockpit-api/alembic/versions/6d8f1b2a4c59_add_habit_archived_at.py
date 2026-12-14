"""Add habits.archived_at

Revision ID: 6d8f1b2a4c59
Revises: 5c7e0a3d9f48
Create Date: 2026-12-14 00:00:03.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "6d8f1b2a4c59"
down_revision: str | None = "5c7e0a3d9f48"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("habits", sa.Column("archived_at", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("habits", "archived_at")
