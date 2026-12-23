"""Add the dashboard feature and grant it to every existing user

The dashboard endpoints moved from `get_current_user` to `require_permission(dashboard, ...)`. Every user
who had a dashboard keeps it: admins get all four permissions, other users `read` and `update`.

Revision ID: 0a1044a7269d
Revises: aca5ae3667fd
Create Date: 2026-12-21 00:00:00.000000

"""

from collections.abc import Sequence
from datetime import datetime
from uuid import uuid4

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0a1044a7269d"
down_revision: str | None = "aca5ae3667fd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FEATURE = "dashboard"
ACTIONS = ["create", "read", "update", "delete"]
USER_ACTIONS = ["read", "update"]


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


def _grant(connection: sa.engine.Connection, user_id: str, perm_ids: list[str], now: datetime) -> None:
    for pid in perm_ids:
        already = connection.execute(
            sa.text("SELECT id FROM user_permissions WHERE user_id = :uid AND permission_id = :pid"),
            {"uid": user_id, "pid": pid},
        ).fetchone()
        if already:
            continue
        connection.execute(
            sa.text(
                "INSERT INTO user_permissions (id, user_id, permission_id, created_at, updated_at)"
                " VALUES (:id, :uid, :pid, :ca, :ua)"
            ),
            {"id": str(uuid4()), "uid": user_id, "pid": pid, "ca": now, "ua": now},
        )


def upgrade() -> None:
    """Insert the dashboard feature with 4 permissions; admins get all, other users read and update."""
    connection = op.get_bind()
    now = datetime.now()
    perm_ids = _seed_permissions(connection, _seed_feature(connection, now), now)
    users = connection.execute(
        sa.text("SELECT u.id, ur.name FROM users u LEFT JOIN user_roles ur ON u.role_id = ur.id")
    ).fetchall()
    for user_id, role_name in users:
        actions = ACTIONS if role_name == "Admin" else USER_ACTIONS
        _grant(connection, user_id, [perm_ids[a] for a in actions if a in perm_ids], now)


def downgrade() -> None:
    """Remove the dashboard feature, its permissions and every grant of them."""
    connection = op.get_bind()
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
