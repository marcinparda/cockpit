"""Backfill habits.archived_at for already archived Habits

Revision ID: 7e9a2c3b5d60
Revises: 6d8f1b2a4c59
Create Date: 2026-12-14 00:00:04.000000

"""

from collections.abc import Sequence

from alembic import op

revision: str = "7e9a2c3b5d60"
down_revision: str | None = "6d8f1b2a4c59"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # An archived Habit gets its last Entry's date, or its creation day when it has none.
    op.execute(
        """
        UPDATE habits SET archived_at = COALESCE(
            (SELECT MAX(e.logged_at) FROM habit_entries e WHERE e.habit_id = habits.id),
            (SELECT MIN(s.start_date) FROM habit_schedules s WHERE s.habit_id = habits.id),
            habits.created_at::date
        )
        WHERE is_archived
        """
    )


def downgrade() -> None:
    # Only archived Habits were backfilled; the column itself is dropped by the previous migration's downgrade.
    op.execute("UPDATE habits SET archived_at = NULL WHERE is_archived")
