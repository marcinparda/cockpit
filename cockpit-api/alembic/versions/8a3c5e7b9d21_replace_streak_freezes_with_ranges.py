"""Replace per-day Streak freezes with date-range freezes over several Habits

The old per-day freeze rows were never used and are dropped, not migrated.

Revision ID: 8a3c5e7b9d21
Revises: 7e9a2c3b5d60
Create Date: 2026-12-16 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from alembic import op

revision: str = "8a3c5e7b9d21"
down_revision: str | None = "7e9a2c3b5d60"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_index("ix_habit_streak_freezes_habit_id", table_name="habit_streak_freezes")
    op.drop_table("habit_streak_freezes")

    op.create_table(
        "habit_streak_freezes",
        sa.Column("id", PG_UUID(as_uuid=True), primary_key=True, server_default=sa.text("uuid_generate_v4()")),
        sa.Column("user_id", PG_UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("reason", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("start_date <= end_date", name="ck_habit_streak_freezes_range"),
    )
    op.create_index("ix_habit_streak_freezes_user_id", "habit_streak_freezes", ["user_id"])

    op.create_table(
        "habit_streak_freeze_habits",
        sa.Column("id", PG_UUID(as_uuid=True), primary_key=True, server_default=sa.text("uuid_generate_v4()")),
        sa.Column(
            "freeze_id",
            PG_UUID(as_uuid=True),
            sa.ForeignKey("habit_streak_freezes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("habit_id", PG_UUID(as_uuid=True), sa.ForeignKey("habits.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("freeze_id", "habit_id", name="uq_habit_streak_freeze_habits_freeze_habit"),
    )
    op.create_index("ix_habit_streak_freeze_habits_habit_id", "habit_streak_freeze_habits", ["habit_id"])


def downgrade() -> None:
    op.drop_index("ix_habit_streak_freeze_habits_habit_id", table_name="habit_streak_freeze_habits")
    op.drop_table("habit_streak_freeze_habits")
    op.drop_index("ix_habit_streak_freezes_user_id", table_name="habit_streak_freezes")
    op.drop_table("habit_streak_freezes")

    op.create_table(
        "habit_streak_freezes",
        sa.Column("id", PG_UUID(as_uuid=True), primary_key=True, server_default=sa.text("uuid_generate_v4()")),
        sa.Column("habit_id", PG_UUID(as_uuid=True), sa.ForeignKey("habits.id"), nullable=False),
        sa.Column("user_id", PG_UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("freeze_date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("habit_id", "freeze_date", name="uq_habit_streak_freezes_habit_date"),
    )
    op.create_index("ix_habit_streak_freezes_habit_id", "habit_streak_freezes", ["habit_id"])
