"""Merge the Meeple Tile and uuid_generate_v4 heads

Both migrations branched off `0a1044a7269d`, so `alembic upgrade head` failed on two heads.
This revision only joins them: it changes no schema and no data.

Revision ID: ff94087529c9
Revises: 1b7d9e4a6c20, 4d7e2b9a1c35
Create Date: 2026-12-24 17:40:26.580184

"""

from collections.abc import Sequence

revision: str = "ff94087529c9"
down_revision: str | Sequence[str] | None = ("1b7d9e4a6c20", "4d7e2b9a1c35")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
