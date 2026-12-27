"""Migration 7c2e5a9d1f84 copies each Habits Permission of a User to the same action of Year Goals."""

import importlib.util
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

MIGRATION = Path(__file__).parents[3] / "alembic/versions/7c2e5a9d1f84_add_year_goals_feature_and_tile.py"
# SQLite stands in for Postgres: the migration is plain SQL. Its datetime adapter warns on Python 3.12.
pytestmark = pytest.mark.filterwarnings("ignore:The default datetime adapter:DeprecationWarning")

ACTIONS = ["create", "read", "update", "delete"]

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
    (
        "CREATE TABLE tiles (key TEXT, name TEXT, description TEXT, icon TEXT, sort_order INTEGER,"
        " permission_id TEXT, required_role_id TEXT, created_at TIMESTAMP, updated_at TIMESTAMP)"
    ),
]


def _load_migration():
    spec = importlib.util.spec_from_file_location(MIGRATION.stem, MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def connection():
    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        for statement in SCHEMA:
            conn.execute(sa.text(statement))
        for action in ACTIONS:
            conn.execute(
                sa.text("INSERT INTO actions (id, name) VALUES (:id, :name)"), {"id": f"a-{action}", "name": action}
            )
        conn.execute(sa.text("INSERT INTO features (id, name) VALUES ('f-habits', 'habits')"))
        for action in ACTIONS:
            conn.execute(
                sa.text("INSERT INTO permissions (id, feature_id, action_id) VALUES (:id, 'f-habits', :aid)"),
                {"id": f"habits-{action}", "aid": f"a-{action}"},
            )
        yield conn


def _grant_habits(conn, user: str, actions: list[str]) -> None:
    for action in actions:
        conn.execute(
            sa.text("INSERT INTO user_permissions (id, user_id, permission_id) VALUES (:id, :uid, :pid)"),
            {"id": f"{user}-{action}", "uid": user, "pid": f"habits-{action}"},
        )


def _year_goals_actions(conn, user: str) -> set[str]:
    rows = conn.execute(
        sa.text(
            "SELECT a.name FROM user_permissions up"
            " JOIN permissions p ON up.permission_id = p.id"
            " JOIN features f ON p.feature_id = f.id"
            " JOIN actions a ON p.action_id = a.id"
            " WHERE f.name = 'year_goals' AND up.user_id = :uid"
        ),
        {"uid": user},
    )
    return {row[0] for row in rows}


def _upgrade(conn) -> None:
    with Operations.context(MigrationContext.configure(conn)):
        _load_migration().upgrade()


def test_user_with_habits_permissions_gets_the_matching_year_goals_ones(connection):
    _grant_habits(connection, "reader", ["read"])
    _grant_habits(connection, "owner", ACTIONS)

    _upgrade(connection)

    assert _year_goals_actions(connection, "reader") == {"read"}
    assert _year_goals_actions(connection, "owner") == set(ACTIONS)


def test_user_without_habits_permissions_gets_no_year_goals_ones(connection):
    _grant_habits(connection, "holder", ["read"])

    _upgrade(connection)

    assert _year_goals_actions(connection, "bystander") == set()
