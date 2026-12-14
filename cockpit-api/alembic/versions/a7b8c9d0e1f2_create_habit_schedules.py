"""Create the habit_schedules table

Revision ID: a7b8c9d0e1f2
Revises: d1e2f3a4b5c6
Create Date: 2026-12-14 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from alembic import op

revision: str = "a7b8c9d0e1f2"
down_revision: str | None = "d1e2f3a4b5c6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "habit_schedules",
        sa.Column("id", PG_UUID(as_uuid=True), primary_key=True, server_default=sa.text("uuid_generate_v4()")),
        sa.Column("habit_id", PG_UUID(as_uuid=True), sa.ForeignKey("habits.id", ondelete="CASCADE"), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("interval_days", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("habit_id", "start_date", name="uq_habit_schedules_habit_start"),
        sa.CheckConstraint("interval_days >= 1", name="ck_habit_schedules_interval_positive"),
    )
    op.add_column("preset_habits", sa.Column("default_interval_days", sa.Integer(), nullable=False, server_default="1"))


def downgrade() -> None:
    op.drop_column("preset_habits", "default_interval_days")
    op.drop_table("habit_schedules")
