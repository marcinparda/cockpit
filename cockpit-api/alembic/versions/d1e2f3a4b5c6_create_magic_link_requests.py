"""Create magic_link_requests table

Revision ID: d1e2f3a4b5c6
Revises: c9d0e1f2a3b4
Create Date: 2026-12-11 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d1e2f3a4b5c6"
down_revision: str | None = "c9d0e1f2a3b4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "magic_link_requests",
        sa.Column(
            "id", sa.dialects.postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("code_attempt_count", sa.Integer(), nullable=False),
        sa.Column("redirect_uri", sa.String(2048), nullable=True),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("is_used", sa.Boolean(), nullable=False),
        sa.Column("is_cancelled", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_magic_link_requests_user_id", "magic_link_requests", ["user_id"])
    op.create_index("ix_magic_link_requests_token_hash", "magic_link_requests", ["token_hash"], unique=True)
    op.create_index("ix_magic_link_requests_expires_at", "magic_link_requests", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_magic_link_requests_expires_at", table_name="magic_link_requests")
    op.drop_index("ix_magic_link_requests_token_hash", table_name="magic_link_requests")
    op.drop_index("ix_magic_link_requests_user_id", table_name="magic_link_requests")
    op.drop_table("magic_link_requests")
