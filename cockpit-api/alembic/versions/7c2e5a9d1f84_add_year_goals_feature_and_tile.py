"""Add the Year Goals feature and its Dashboard Tile, and merge the two migration heads

Every User who holds a Habits Permission gets the same action of the Year Goals feature, so the
Users who track habits keep the same access to the new App. The Tile needs `year_goals:read`.
The Tile's URL comes from the `TILE_URLS` setting (key `year-goals`): set it before deploying.

The revision also merges the Meeple Tile and the `uuid_generate_v4` migrations, which both
branched off `0a1044a7269d`.

Revision ID: 7c2e5a9d1f84
Revises: 1b7d9e4a6c20, 4d7e2b9a1c35
Create Date: 2026-12-24 00:00:00.000000

"""

from collections.abc import Sequence
from datetime import datetime
from uuid import uuid4

import sqlalchemy as sa

from alembic import op

revision: str = "7c2e5a9d1f84"
down_revision: str | Sequence[str] | None = ("1b7d9e4a6c20", "4d7e2b9a1c35")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FEATURE = "year_goals"
HOLDS_FEATURE = "habits"
ACTIONS = ["create", "read", "update", "delete"]

TILE = {
    "key": "year-goals",
    "name": "Year Goals",
    "icon": "target",
    "description": "Plan the goals of the year and follow your progress month by month.",
}


def _seed_feature(connection: sa.engine.Connection, now: datetime) -> str:
    existing = connection.execute(sa.text("SELECT id FROM features WHERE name = :name"), {"name": FEATURE}).fetchone()
    if existing:
        return str(existing[0])
    feature_id = str(uuid4())
    connection.execute(
        sa.text("INSERT INTO features (id, name, created_at, updated_at) VALUES (:id, :name, :ca, :ua)"),
        {"id": feature_id, "name": FEATURE, "ca": now, "ua": now},
    )
    return feature_id


def _seed_permissions(connection: sa.engine.Connection, feature_id: str, now: datetime) -> dict[str, str]:
    """Permission id per action name."""
    perm_ids: dict[str, str] = {}
    for action_name in ACTIONS:
        action_row = connection.execute(
            sa.text("SELECT id FROM actions WHERE name = :name"), {"name": action_name}
        ).fetchone()
        if action_row is None:
            continue
        existing = connection.execute(
            sa.text("SELECT id FROM permissions WHERE feature_id = :fid AND action_id = :aid"),
            {"fid": feature_id, "aid": action_row[0]},
        ).fetchone()
        if existing:
            perm_ids[action_name] = str(existing[0])
            continue
        perm_id = str(uuid4())
        connection.execute(
            sa.text(
                "INSERT INTO permissions (id, feature_id, action_id, created_at, updated_at)"
                " VALUES (:id, :fid, :aid, :ca, :ua)"
            ),
            {"id": perm_id, "fid": feature_id, "aid": action_row[0], "ca": now, "ua": now},
        )
        perm_ids[action_name] = perm_id
    return perm_ids


def _grant_to_holders_of_habits(connection: sa.engine.Connection, perm_ids: dict[str, str], now: datetime) -> None:
    held = connection.execute(
        sa.text(
            "SELECT up.user_id, a.name FROM user_permissions up"
            " JOIN permissions p ON up.permission_id = p.id"
            " JOIN features f ON p.feature_id = f.id"
            " JOIN actions a ON p.action_id = a.id"
            " WHERE f.name = :feature"
        ),
        {"feature": HOLDS_FEATURE},
    ).fetchall()
    for user_id, action_name in held:
        perm_id = perm_ids.get(action_name)
        if perm_id is None:
            continue
        already = connection.execute(
            sa.text("SELECT id FROM user_permissions WHERE user_id = :uid AND permission_id = :pid"),
            {"uid": user_id, "pid": perm_id},
        ).fetchone()
        if already:
            continue
        connection.execute(
            sa.text(
                "INSERT INTO user_permissions (id, user_id, permission_id, created_at, updated_at)"
                " VALUES (:id, :uid, :pid, :ca, :ua)"
            ),
            {"id": str(uuid4()), "uid": user_id, "pid": perm_id, "ca": now, "ua": now},
        )


def upgrade() -> None:
    connection = op.get_bind()
    now = datetime.now()
    perm_ids = _seed_permissions(connection, _seed_feature(connection, now), now)
    _grant_to_holders_of_habits(connection, perm_ids, now)
    connection.execute(
        sa.text(
            "INSERT INTO tiles (key, name, description, icon, sort_order, permission_id,"
            " required_role_id, created_at, updated_at)"
            " VALUES (:key, :name, :description, :icon,"
            " (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tiles), :permission_id, NULL, :ca, :ua)"
        ),
        {**TILE, "permission_id": perm_ids["read"], "ca": now, "ua": now},
    )


def downgrade() -> None:
    """Remove the Tile, the Permissions of the feature, every grant of them and the feature."""
    connection = op.get_bind()
    connection.execute(sa.text("DELETE FROM tiles WHERE key = :key"), {"key": TILE["key"]})
    feature_row = connection.execute(
        sa.text("SELECT id FROM features WHERE name = :name"), {"name": FEATURE}
    ).fetchone()
    if feature_row is None:
        return
    feature_id = feature_row[0]
    connection.execute(
        sa.text(
            "DELETE FROM user_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE feature_id = :fid)"
        ),
        {"fid": feature_id},
    )
    connection.execute(sa.text("DELETE FROM permissions WHERE feature_id = :fid"), {"fid": feature_id})
    connection.execute(sa.text("DELETE FROM features WHERE id = :fid"), {"fid": feature_id})
