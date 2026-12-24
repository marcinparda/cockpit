"""Generate every table id with uuid_generate_v4()

Eight tables defaulted `id` to `gen_random_uuid()` and `permissions` had no default in the database. Only the column
default changes; existing rows keep their IDs.

Revision ID: 4d7e2b9a1c35
Revises: 0a1044a7269d
Create Date: 2026-12-24 00:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "4d7e2b9a1c35"
down_revision: str | None = "0a1044a7269d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# table -> default before this migration (None: no default)
TABLES: dict[str, str | None] = {
    "access_tokens": "gen_random_uuid()",
    "refresh_tokens": "gen_random_uuid()",
    "magic_link_requests": "gen_random_uuid()",
    "oauth_clients": "gen_random_uuid()",
    "oauth_authorization_codes": "gen_random_uuid()",
    "oauth_access_tokens": "gen_random_uuid()",
    "actions": "gen_random_uuid()",
    "features": "gen_random_uuid()",
    "permissions": None,
}


def upgrade() -> None:
    op.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";')
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ALTER COLUMN id SET DEFAULT uuid_generate_v4()")


def downgrade() -> None:
    for table, previous in TABLES.items():
        if previous is None:
            op.execute(f"ALTER TABLE {table} ALTER COLUMN id DROP DEFAULT")
        else:
            op.execute(f"ALTER TABLE {table} ALTER COLUMN id SET DEFAULT {previous}")
