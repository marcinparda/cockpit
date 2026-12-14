"""Drop the old Habit frequency columns and enum

Revision ID: 5c7e0a3d9f48
Revises: 4b2d8e6f1a93
Create Date: 2026-12-14 00:00:02.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "5c7e0a3d9f48"
down_revision: str | None = "4b2d8e6f1a93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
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
