"""Index every foreign key column

Revision ID: aca5ae3667fd
Revises: fb220b419c2a
Create Date: 2026-12-19 00:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

revision: str = "aca5ae3667fd"
down_revision: str | None = "fb220b419c2a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


FK_INDEXES = [
    ("ix_habits_category_id", "habits", "category_id"),
    ("ix_permissions_feature_id", "permissions", "feature_id"),
    ("ix_permissions_action_id", "permissions", "action_id"),
    ("ix_user_permissions_permission_id", "user_permissions", "permission_id"),
    ("ix_users_created_by", "users", "created_by"),
    ("ix_users_role_id", "users", "role_id"),
]


def upgrade() -> None:
    for name, table, column in FK_INDEXES:
        op.create_index(name, table, [column])


def downgrade() -> None:
    for name, table, _ in reversed(FK_INDEXES):
        op.drop_index(name, table_name=table)
