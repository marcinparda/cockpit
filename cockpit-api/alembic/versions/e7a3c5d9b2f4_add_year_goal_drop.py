"""Add dropping to Year goals (when, and an optional reason)

Revision ID: e7a3c5d9b2f4
Revises: d6f2b4a8c1e3
Create Date: 2026-12-26 16:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e7a3c5d9b2f4"
down_revision: str | None = "d6f2b4a8c1e3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("year_goals", sa.Column("dropped_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("year_goals", sa.Column("drop_reason", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("year_goals", "drop_reason")
    op.drop_column("year_goals", "dropped_at")
