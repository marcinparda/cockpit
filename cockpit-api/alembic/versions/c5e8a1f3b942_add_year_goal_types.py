"""Add the type, direction and format of a Year goal (monthly goals and averages)

Revision ID: c5e8a1f3b942
Revises: a3d91c5e7b20
Create Date: 2026-12-26 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c5e8a1f3b942"
down_revision: str | None = "a3d91c5e7b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("year_goals", sa.Column("type", sa.String(length=10), nullable=False, server_default="counter"))
    op.add_column("year_goals", sa.Column("direction", sa.String(length=10), nullable=True))
    op.add_column("year_goals", sa.Column("format", sa.String(length=10), nullable=True))
    # A time of day target may be 0:00.
    op.drop_constraint("ck_year_goals_target_positive", "year_goals", type_="check")
    op.create_check_constraint("ck_year_goals_target_positive", "year_goals", "target >= 0")
    op.create_check_constraint("ck_year_goals_type", "year_goals", "type IN ('counter', 'monthly', 'average')")
    op.create_check_constraint("ck_year_goals_direction", "year_goals", "direction IN ('at_least', 'at_most')")
    op.create_check_constraint("ck_year_goals_format", "year_goals", "format IN ('number', 'duration', 'time')")


def downgrade() -> None:
    op.drop_constraint("ck_year_goals_format", "year_goals", type_="check")
    op.drop_constraint("ck_year_goals_direction", "year_goals", type_="check")
    op.drop_constraint("ck_year_goals_type", "year_goals", type_="check")
    op.drop_constraint("ck_year_goals_target_positive", "year_goals", type_="check")
    op.create_check_constraint("ck_year_goals_target_positive", "year_goals", "target > 0")
    op.drop_column("year_goals", "format")
    op.drop_column("year_goals", "direction")
    op.drop_column("year_goals", "type")
