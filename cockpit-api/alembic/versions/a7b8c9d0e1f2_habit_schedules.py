"""Replace Habit frequencies with Schedules (every N days)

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

# Old frequency -> interval in days (custom_days_per_week X -> floor(7 / X), at least 1).
_INTERVAL_SQL = """
CASE frequency_type::text
    WHEN 'daily' THEN 1
    WHEN 'weekly' THEN 7
    WHEN 'custom_interval' THEN GREATEST(COALESCE(frequency_value, 1), 1)
    WHEN 'custom_days_per_week' THEN GREATEST(7 / GREATEST(COALESCE(frequency_value, 1), 1), 1)
    ELSE 1
END
"""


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
    op.create_index("ix_habit_schedules_habit_id", "habit_schedules", ["habit_id"])

    # One Schedule per existing Habit, starting on its creation day in the User's
    # Settings timezone (UTC when none is set).
    op.execute(
        f"""
        INSERT INTO habit_schedules (habit_id, start_date, interval_days)
        SELECT h.id,
               (h.created_at AT TIME ZONE COALESCE(s.timezone, 'UTC'))::date,
               {_INTERVAL_SQL}
        FROM habits h
        LEFT JOIN user_habit_settings s ON s.user_id = h.user_id
        """
    )

    op.add_column("preset_habits", sa.Column("default_interval_days", sa.Integer(), nullable=False, server_default="1"))
    op.execute("UPDATE preset_habits SET default_interval_days = 7 WHERE default_frequency_type::text = 'weekly'")
    op.drop_column("preset_habits", "default_frequency_type")
    op.drop_column("habits", "frequency_type")
    op.drop_column("habits", "frequency_value")
    op.execute("DROP TYPE IF EXISTS frequency_type_enum")


def downgrade() -> None:
    op.execute("CREATE TYPE frequency_type_enum AS ENUM ('daily', 'weekly', 'custom_days_per_week', 'custom_interval')")
    freq = sa.Enum(
        "daily", "weekly", "custom_days_per_week", "custom_interval", name="frequency_type_enum", create_type=False
    )
    op.add_column("habits", sa.Column("frequency_type", freq, nullable=False, server_default="daily"))
    op.add_column("habits", sa.Column("frequency_value", sa.Integer(), nullable=True))
    op.add_column("preset_habits", sa.Column("default_frequency_type", freq, nullable=False, server_default="daily"))

    # Back to the closest old type, from each Habit's latest Schedule.
    op.execute(
        """
        UPDATE habits h SET
            frequency_type = (CASE WHEN l.interval_days = 1 THEN 'daily'
                                   WHEN l.interval_days = 7 THEN 'weekly'
                                   ELSE 'custom_interval' END)::frequency_type_enum,
            frequency_value = CASE WHEN l.interval_days IN (1, 7) THEN NULL ELSE l.interval_days END
        FROM (
            SELECT DISTINCT ON (habit_id) habit_id, interval_days
            FROM habit_schedules ORDER BY habit_id, start_date DESC
        ) l
        WHERE l.habit_id = h.id
        """
    )
    op.execute("UPDATE preset_habits SET default_frequency_type = 'weekly' WHERE default_interval_days = 7")
    op.drop_column("preset_habits", "default_interval_days")
    op.drop_index("ix_habit_schedules_habit_id", table_name="habit_schedules")
    op.drop_table("habit_schedules")
