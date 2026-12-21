"""Backfill one Schedule per Habit from its old frequency

Each Habit gets one Schedule starting on its creation day in the User's Settings
timezone (UTC when none is set): daily -> 1, weekly -> 7, custom_interval N -> N,
custom_days_per_week X -> floor(7 / X). Entries and best_streak are untouched.

Revision ID: 4b2d8e6f1a93
Revises: 3f1a9c4e7b21
Create Date: 2026-12-14 00:00:01.000000

"""

from collections.abc import Sequence

from alembic import op

revision: str = "4b2d8e6f1a93"
down_revision: str | None = "3f1a9c4e7b21"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_INTERVAL_SQL = """
CASE h.frequency_type::text
    WHEN 'daily' THEN 1
    WHEN 'weekly' THEN 7
    WHEN 'custom_interval' THEN GREATEST(COALESCE(h.frequency_value, 1), 1)
    WHEN 'custom_days_per_week' THEN GREATEST(7 / GREATEST(COALESCE(h.frequency_value, 1), 1), 1)
    ELSE 1
END
"""


def upgrade() -> None:
    op.execute(
        f"""
        INSERT INTO habit_schedules (habit_id, start_date, interval_days)
        SELECT h.id,
               (h.created_at AT TIME ZONE COALESCE(NULLIF(s.timezone, ''), 'UTC'))::date,
               {_INTERVAL_SQL}
        FROM habits h
        LEFT JOIN user_habit_settings s ON s.user_id = h.user_id
        """  # noqa: S608  # deployed migration, kept as written
    )
    op.execute("UPDATE preset_habits SET default_interval_days = 7 WHERE default_frequency_type::text = 'weekly'")


def downgrade() -> None:
    # Back to the closest old type, from each Habit's latest Schedule (earlier Schedules are lost).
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
    op.execute("DELETE FROM habit_schedules")
