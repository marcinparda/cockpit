"""Add the optional note of a Year goal's month

Revision ID: a3d91c5e7b20
Revises: 4b0f8f2775d7
Create Date: 2026-12-26 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a3d91c5e7b20"
down_revision: str | None = "4b0f8f2775d7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("year_goal_months", sa.Column("note", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("year_goal_months", "note")
