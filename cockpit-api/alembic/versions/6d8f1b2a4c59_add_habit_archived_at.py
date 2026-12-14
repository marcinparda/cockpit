"""Add habits.archived_at and backfill it for archived Habits

Revision ID: 6d8f1b2a4c59
Revises: 5c7e0a3d9f48
Create Date: 2026-12-14 00:00:03.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "6d8f1b2a4c59"
down_revision: str | None = "5c7e0a3d9f48"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("habits", sa.Column("archived_at", sa.Date(), nullable=True))
    # An already archived Habit gets its last Entry's date, or its creation day when it has none.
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
    op.drop_column("habits", "archived_at")
