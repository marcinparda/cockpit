"""Migration fe9da23b6cc5 adds the Meeple Permissions and grants them to Admin users only."""

import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa

MIGRATION = Path(__file__).parents[3] / "alembic/versions/fe9da23b6cc5_grant_meeple_narrator_permissions.py"
# SQLite stands in for Postgres: the seeding is plain SQL. Its datetime adapter warns on Python 3.12.
pytestmark = pytest.mark.filterwarnings("ignore:The default datetime adapter:DeprecationWarning")

SCHEMA = [
    "CREATE TABLE features (id TEXT PRIMARY KEY, name TEXT, created_at TIMESTAMP, updated_at TIMESTAMP)",
    "CREATE TABLE actions (id TEXT PRIMARY KEY, name TEXT)",
    (
        "CREATE TABLE permissions (id TEXT PRIMARY KEY, feature_id TEXT, action_id TEXT,"
        " created_at TIMESTAMP, updated_at TIMESTAMP)"
    ),
    (
        "CREATE TABLE user_permissions (id TEXT PRIMARY KEY, user_id TEXT, permission_id TEXT,"
        " created_at TIMESTAMP, updated_at TIMESTAMP)"
    ),
    "CREATE TABLE user_roles (id TEXT PRIMARY KEY, name TEXT)",
    "CREATE TABLE users (id TEXT PRIMARY KEY, role_id TEXT)",
]


def _load_migration():
    spec = importlib.util.spec_from_file_location(MIGRATION.stem, MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_managing_permissions_go_to_admins_and_nobody_else():
    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        for statement in SCHEMA:
            conn.execute(sa.text(statement))
        for action in ["create", "read", "update", "delete"]:
            conn.execute(sa.text("INSERT INTO actions VALUES (:id, :name)"), {"id": f"a-{action}", "name": action})
        conn.execute(sa.text("INSERT INTO user_roles VALUES ('r-admin', 'Admin'), ('r-user', 'User')"))
        conn.execute(sa.text("INSERT INTO users VALUES ('admin', 'r-admin'), ('plain', 'r-user')"))

        _load_migration()._seed_permissions(conn)

        granted = conn.execute(
            sa.text(
                "SELECT up.user_id, a.name FROM user_permissions up"
                " JOIN permissions p ON up.permission_id = p.id"
                " JOIN features f ON p.feature_id = f.id"
                " JOIN actions a ON p.action_id = a.id WHERE f.name = 'meeple'"
            )
        ).fetchall()
    assert sorted(granted) == [("admin", "create"), ("admin", "delete"), ("admin", "update")]


def test_seeding_twice_changes_nothing():
    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        for statement in SCHEMA:
            conn.execute(sa.text(statement))
        conn.execute(sa.text("INSERT INTO actions VALUES ('a-create', 'create'), ('a-update', 'update')"))
        conn.execute(sa.text("INSERT INTO user_roles VALUES ('r-admin', 'Admin')"))
        conn.execute(sa.text("INSERT INTO users VALUES ('admin', 'r-admin')"))
        migration = _load_migration()

        migration._seed_permissions(conn)
        migration._seed_permissions(conn)

        counts = conn.execute(
            sa.text(
                "SELECT (SELECT COUNT(*) FROM features), (SELECT COUNT(*) FROM permissions),"
                " (SELECT COUNT(*) FROM user_permissions)"
            )
        ).fetchone()
    assert tuple(counts or ()) == (1, 2, 2)
