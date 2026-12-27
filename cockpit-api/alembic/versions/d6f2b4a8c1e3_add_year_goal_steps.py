"""Add the steps of a Year goal (goals made of named steps)

Revision ID: d6f2b4a8c1e3
Revises: c5e8a1f3b942
Create Date: 2026-12-26 14:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "d6f2b4a8c1e3"
down_revision: str | None = "c5e8a1f3b942"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_year_goals_type", "year_goals", type_="check")
    op.create_check_constraint("ck_year_goals_type", "year_goals", "type IN ('counter', 'monthly', 'average', 'steps')")
    op.create_table(
        "year_goal_steps",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("goal_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("done_month", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("done_month BETWEEN 1 AND 12", name="ck_year_goal_steps_done_month"),
        sa.ForeignKeyConstraint(["goal_id"], ["year_goals.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_year_goal_steps_goal_id", "year_goal_steps", ["goal_id"])


def downgrade() -> None:
    op.drop_index("ix_year_goal_steps_goal_id", table_name="year_goal_steps")
    op.drop_table("year_goal_steps")
    op.execute("DELETE FROM year_goals WHERE type = 'steps'")
    op.drop_constraint("ck_year_goals_type", "year_goals", type_="check")
    op.create_check_constraint("ck_year_goals_type", "year_goals", "type IN ('counter', 'monthly', 'average')")
