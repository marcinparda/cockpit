"""Seed the Dashboard Tile catalog with the Tiles the frontend hardcoded before

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-11-29 00:01:00.000000

"""

from datetime import datetime
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b8c9d0e1f2a3"
down_revision: Union[str, None] = "a7b8c9d0e1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Access: `feature` = the User needs that Feature's `read` Permission; `role` = the User needs that Role.
# Every key needs a matching entry in the TILE_URLS setting in src/core/config.py.
TILES = [
    {
        "key": "syncthing",
        "name": "Syncthing",
        "icon": "brain",
        "feature": "brain",
        "role": None,
        "description": "Personal knowledge base synchronization tool. Syncing: Notes, reviews, summaries, projects.",
    },
    {
        "key": "twodo",
        "name": "Twodo",
        "icon": "check-square",
        "feature": "vikunja",
        "role": None,
        "description": "Track your todo tasks in a collaborative mode. Powered by Vikunja",
    },
    {
        "key": "actual-budget",
        "name": "Actual budget",
        "icon": "dollar-sign",
        "feature": None,
        "role": "Admin",
        "description": "Track your expenses and manage your budget effectively with your team. Powered by Actual.",
    },
    {
        "key": "cv",
        "name": "CV",
        "icon": "user",
        "feature": None,
        "role": "Admin",
        "description": "Professional CV and resume showcase with detailed experience and skills.",
    },
    {
        "key": "redis-store",
        "name": "Redis Store",
        "icon": "database",
        "feature": "redis_store",
        "role": None,
        "description": "Browse and manage Redis store key-value entries.",
    },
    {
        "key": "habits",
        "name": "Habits",
        "icon": "activity",
        "feature": "habits",
        "role": None,
        "description": "Track your daily habits with streaks, graphs, and push reminders.",
    },
    {
        "key": "storybook",
        "name": "Storybook",
        "icon": "book-open",
        "feature": None,
        "role": "Admin",
        "description": "UI component library documentation and visual testing.",
    },
]


def _read_permission_id(connection: sa.engine.Connection, feature: str) -> object:
    row = connection.execute(
        sa.text(
            "SELECT p.id FROM permissions p"
            " JOIN features f ON p.feature_id = f.id"
            " JOIN actions a ON p.action_id = a.id"
            " WHERE f.name = :feature AND a.name = 'read'"
        ),
        {"feature": feature},
    ).fetchone()
    if row is None:
        raise RuntimeError(f"Permission {feature}:read not found")
    return row[0]


def _role_id(connection: sa.engine.Connection, role: str) -> object:
    row = connection.execute(sa.text("SELECT id FROM user_roles WHERE name = :name"), {"name": role}).fetchone()
    if row is None:
        raise RuntimeError(f"Role {role} not found")
    return row[0]


def upgrade() -> None:
    connection = op.get_bind()
    now = datetime.now()
    for sort_order, tile in enumerate(TILES):
        connection.execute(
            sa.text(
                "INSERT INTO tiles (key, name, description, icon, sort_order, permission_id,"
                " required_role_id, created_at, updated_at)"
                " VALUES (:key, :name, :description, :icon, :sort_order, :permission_id,"
                " :required_role_id, :ca, :ua)"
            ),
            {
                "key": tile["key"],
                "name": tile["name"],
                "description": tile["description"],
                "icon": tile["icon"],
                "sort_order": sort_order,
                "permission_id": _read_permission_id(connection, tile["feature"]) if tile["feature"] else None,
                "required_role_id": _role_id(connection, tile["role"]) if tile["role"] else None,
                "ca": now,
                "ua": now,
            },
        )


def downgrade() -> None:
    connection = op.get_bind()
    connection.execute(
        sa.text("DELETE FROM tiles WHERE key = ANY(:keys)"),
        {"keys": [t["key"] for t in TILES]},
    )
