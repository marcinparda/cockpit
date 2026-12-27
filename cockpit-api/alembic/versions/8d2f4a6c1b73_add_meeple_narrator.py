"""Add the Meeple Narrator: games, recordings and the Meeple managing Permissions

The `meeple` feature has create, update and delete Permissions (managing the Narrator's games and
recordings). Listening needs no Permission, only a session. Every Admin user is granted the three
(admins pass every API check, but the App reads the granted Permissions to show the managing controls);
nobody else is granted them here.

Revision ID: 8d2f4a6c1b73
Revises: e7a3c5d9b2f4
Create Date: 2026-12-27 00:00:00.000000

"""

from collections.abc import Sequence
from datetime import datetime
from uuid import uuid4

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "8d2f4a6c1b73"
down_revision: str | None = "e7a3c5d9b2f4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FEATURE = "meeple"
ACTIONS = ["create", "update", "delete"]


def _seed_permissions(connection: sa.engine.Connection) -> None:
    """Idempotent: an older migration that seeds every feature of the `Features` enum may have added some."""
    now = datetime.now()
    admin_ids = [
        row[0]
        for row in connection.execute(
            sa.text("SELECT u.id FROM users u JOIN user_roles ur ON u.role_id = ur.id WHERE ur.name = 'Admin'")
        ).fetchall()
    ]
    feature_row = connection.execute(
        sa.text("SELECT id FROM features WHERE name = :name"), {"name": FEATURE}
    ).fetchone()
    if feature_row:
        feature_id = str(feature_row[0])
    else:
        feature_id = str(uuid4())
        connection.execute(
            sa.text("INSERT INTO features (id, name, created_at, updated_at) VALUES (:id, :name, :ca, :ua)"),
            {"id": feature_id, "name": FEATURE, "ca": now, "ua": now},
        )
    for action_name in ACTIONS:
        action_row = connection.execute(
            sa.text("SELECT id FROM actions WHERE name = :name"), {"name": action_name}
        ).fetchone()
        if action_row is None:
            continue
        permission_row = connection.execute(
            sa.text("SELECT id FROM permissions WHERE feature_id = :fid AND action_id = :aid"),
            {"fid": feature_id, "aid": action_row[0]},
        ).fetchone()
        if permission_row:
            permission_id = str(permission_row[0])
        else:
            permission_id = str(uuid4())
            connection.execute(
                sa.text(
                    "INSERT INTO permissions (id, feature_id, action_id, created_at, updated_at)"
                    " VALUES (:id, :fid, :aid, :ca, :ua)"
                ),
                {"id": permission_id, "fid": feature_id, "aid": action_row[0], "ca": now, "ua": now},
            )
        for admin_id in admin_ids:
            granted = connection.execute(
                sa.text("SELECT id FROM user_permissions WHERE user_id = :uid AND permission_id = :pid"),
                {"uid": admin_id, "pid": permission_id},
            ).fetchone()
            if granted:
                continue
            connection.execute(
                sa.text(
                    "INSERT INTO user_permissions (id, user_id, permission_id, created_at, updated_at)"
                    " VALUES (:id, :uid, :pid, :ca, :ua)"
                ),
                {"id": str(uuid4()), "uid": admin_id, "pid": permission_id, "ca": now, "ua": now},
            )


def upgrade() -> None:
    op.create_table(
        "narrator_games",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "narrator_recordings",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("uuid_generate_v4()"), nullable=False),
        sa.Column("game_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("extension", sa.String(length=10), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["game_id"], ["narrator_games.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_narrator_recordings_game_id", "narrator_recordings", ["game_id"])
    _seed_permissions(op.get_bind())


def downgrade() -> None:
    """Drop the tables (the recordings' files stay on disk) and remove the feature, its Permissions and grants."""
    op.drop_index("ix_narrator_recordings_game_id", table_name="narrator_recordings")
    op.drop_table("narrator_recordings")
    op.drop_table("narrator_games")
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
