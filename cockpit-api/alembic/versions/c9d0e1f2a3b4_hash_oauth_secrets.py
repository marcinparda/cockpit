"""Hash OAuth secrets at rest and add a grant id to access tokens

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2026-12-02 00:00:00.000000

Existing rows are hashed in place (SHA-256 hex), so tokens issued before this migration still authenticate.
Each existing access token becomes its own grant, because the chain it came from is unknown.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "c9d0e1f2a3b4"
down_revision: str | None = "b8c9d0e1f2a3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_HASH = "encode(sha256(convert_to({col}, 'UTF8')), 'hex')"


def upgrade() -> None:
    op.drop_index("ix_oauth_authorization_codes_code", table_name="oauth_authorization_codes")
    op.alter_column("oauth_authorization_codes", "code", new_column_name="code_hash")
    op.execute(f"UPDATE oauth_authorization_codes SET code_hash = {_HASH.format(col='code_hash')}")  # noqa: S608  # deployed migration, kept as written
    op.create_index("ix_oauth_authorization_codes_code_hash", "oauth_authorization_codes", ["code_hash"], unique=True)

    op.drop_index("ix_oauth_access_tokens_token", table_name="oauth_access_tokens")
    op.drop_index("ix_oauth_access_tokens_refresh_token", table_name="oauth_access_tokens")
    op.alter_column("oauth_access_tokens", "token", new_column_name="token_hash")
    op.alter_column("oauth_access_tokens", "refresh_token", new_column_name="refresh_token_hash")
    op.execute(
        "UPDATE oauth_access_tokens SET "  # noqa: S608  # deployed migration, kept as written
        f"token_hash = {_HASH.format(col='token_hash')}, "
        "refresh_token_hash = CASE WHEN refresh_token_hash IS NULL THEN NULL "
        f"ELSE {_HASH.format(col='refresh_token_hash')} END"
    )
    op.add_column("oauth_access_tokens", sa.Column("grant_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute("UPDATE oauth_access_tokens SET grant_id = id")
    op.alter_column("oauth_access_tokens", "grant_id", nullable=False)
    op.create_index("ix_oauth_access_tokens_token_hash", "oauth_access_tokens", ["token_hash"], unique=True)
    op.create_index(
        "ix_oauth_access_tokens_refresh_token_hash", "oauth_access_tokens", ["refresh_token_hash"], unique=True
    )
    op.create_index("ix_oauth_access_tokens_grant_id", "oauth_access_tokens", ["grant_id"])


def downgrade() -> None:
    # Hashes cannot be reversed: every issued token and unused code stops working.
    op.execute("DELETE FROM oauth_access_tokens")
    op.execute("DELETE FROM oauth_authorization_codes")

    op.drop_index("ix_oauth_access_tokens_grant_id", table_name="oauth_access_tokens")
    op.drop_index("ix_oauth_access_tokens_refresh_token_hash", table_name="oauth_access_tokens")
    op.drop_index("ix_oauth_access_tokens_token_hash", table_name="oauth_access_tokens")
    op.drop_column("oauth_access_tokens", "grant_id")
    op.alter_column("oauth_access_tokens", "refresh_token_hash", new_column_name="refresh_token")
    op.alter_column("oauth_access_tokens", "token_hash", new_column_name="token")
    op.create_index("ix_oauth_access_tokens_token", "oauth_access_tokens", ["token"], unique=True)
    op.create_index("ix_oauth_access_tokens_refresh_token", "oauth_access_tokens", ["refresh_token"], unique=True)

    op.drop_index("ix_oauth_authorization_codes_code_hash", table_name="oauth_authorization_codes")
    op.alter_column("oauth_authorization_codes", "code_hash", new_column_name="code")
    op.create_index("ix_oauth_authorization_codes_code", "oauth_authorization_codes", ["code"], unique=True)
