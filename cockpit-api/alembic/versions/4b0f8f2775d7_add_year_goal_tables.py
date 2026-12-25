"""Add the Year Goals tables: goal categories, yearly counters and their months

Revision ID: 4b0f8f2775d7
Revises: 7c2e5a9d1f84
Create Date: 2026-12-25 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "4b0f8f2775d7"
down_revision: str | None = "7c2e5a9d1f84"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "year_goal_categories",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=50), nullable=False),
        *_timestamps(),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "name", name="uq_year_goal_categories_user_name"),
    )
    op.create_index("ix_year_goal_categories_user_id", "year_goal_categories", ["user_id"])

    op.create_table(
        "year_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("target", sa.Float(), nullable=False),
        sa.Column("start_month", sa.Integer(), nullable=False),
        sa.Column("unit", sa.String(length=20), nullable=True),
        sa.Column("starting_amount", sa.Float(), server_default="0", nullable=False),
        sa.Column("category_id", postgresql.UUID(as_uuid=True), nullable=True),
        *_timestamps(),
        sa.CheckConstraint("start_month BETWEEN 1 AND 12", name="ck_year_goals_start_month"),
        sa.CheckConstraint("target > 0", name="ck_year_goals_target_positive"),
        sa.CheckConstraint("starting_amount >= 0", name="ck_year_goals_starting_amount"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["category_id"], ["year_goal_categories.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_year_goals_user_year", "year_goals", ["user_id", "year"])
    op.create_index("ix_year_goals_category_id", "year_goals", ["category_id"])

    op.create_table(
        "year_goal_months",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("goal_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("month", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Float(), server_default="0", nullable=False),
        *_timestamps(),
        sa.CheckConstraint("month BETWEEN 1 AND 12", name="ck_year_goal_months_month"),
        sa.CheckConstraint("amount >= 0", name="ck_year_goal_months_amount"),
        sa.ForeignKeyConstraint(["goal_id"], ["year_goals.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("goal_id", "month", name="uq_year_goal_months_goal_month"),
    )
    op.create_index("ix_year_goal_months_goal_id", "year_goal_months", ["goal_id"])


def downgrade() -> None:
    op.drop_table("year_goal_months")
    op.drop_table("year_goals")
    op.drop_table("year_goal_categories")
