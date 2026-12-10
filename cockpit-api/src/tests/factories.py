"""Mock-data factory functions for tests.

Each `make_*` function builds a FRESH object on every call (no shared mutable
module-level defaults). Overrides are applied last so they always win, e.g.:

    user = make_user(email="x@y.com")
"""

import uuid
from datetime import UTC, datetime
from unittest.mock import MagicMock

from src.services.brain.json_types import JsonValue
from src.services.mcp.telemetry import ToolCallRecord
from src.services.redis_store.schemas import StoreEnvelope, StoreMeta


def make_role(**overrides) -> MagicMock:
    """Build a fresh mock Role."""
    defaults = {
        "id": uuid.uuid4(),
        "name": "User",
        "description": "Standard user role",
    }
    defaults.update(overrides)

    role = MagicMock()
    for key, value in defaults.items():
        setattr(role, key, value)
    return role


def make_admin_role(**overrides) -> MagicMock:
    """Build a fresh mock Admin role."""
    defaults = {
        "id": uuid.uuid4(),
        "name": "Admin",
        "description": "Administrator role",
    }
    defaults.update(overrides)
    return make_role(**defaults)


def make_user(**overrides) -> MagicMock:
    """Build a fresh mock User (non-admin by default)."""
    role = overrides.pop("role", None) or make_role()

    created_at = MagicMock()
    created_at.isoformat.return_value = "2024-01-01T00:00:00"

    defaults = {
        "id": uuid.uuid4(),
        "email": f"user-{uuid.uuid4().hex[:8]}@example.com",
        "is_active": True,
        "password_hash": "$2b$04$testhashedpasswordvalue1234567890",
        "role_id": role.id,
        "role": role,
        "password_changed": False,
        "created_at": created_at,
    }
    defaults.update(overrides)

    user = MagicMock()
    for key, value in defaults.items():
        setattr(user, key, value)
    return user


def make_admin_user(**overrides) -> MagicMock:
    """Build a fresh mock admin User."""
    role = overrides.pop("role", None) or make_admin_role()

    defaults = {
        "email": f"admin-{uuid.uuid4().hex[:8]}@example.com",
        "password_hash": "$2b$04$adminhashedpasswordvalue123456789",
        "role": role,
        "role_id": role.id,
    }
    defaults.update(overrides)
    return make_user(**defaults)


def make_habit(**overrides) -> MagicMock:
    """Build a fresh mock Habit."""
    defaults = {
        "id": uuid.uuid4(),
        "user_id": uuid.uuid4(),
        "type": "boolean",
        "best_streak": 0,
        "streak_mode": "soft",
        "frequency_type": "daily",
        "frequency_value": None,
    }
    defaults.update(overrides)

    habit = MagicMock()
    for key, value in defaults.items():
        setattr(habit, key, value)
    return habit


def make_habit_entry(**overrides) -> MagicMock:
    """Build a fresh mock HabitEntry."""
    defaults = {
        "id": uuid.uuid4(),
        "habit_id": uuid.uuid4(),
        "user_id": uuid.uuid4(),
        "logged_at": None,
        "boolean_value": None,
        "numeric_value": None,
        "text_value": None,
    }
    defaults.update(overrides)

    entry = MagicMock()
    for key, value in defaults.items():
        setattr(entry, key, value)
    return entry


def make_permission(**overrides) -> MagicMock:
    """Build a fresh mock Permission."""
    defaults = {
        "id": uuid.uuid4(),
        "feature_id": uuid.uuid4(),
        "action_id": uuid.uuid4(),
    }
    defaults.update(overrides)

    permission = MagicMock()
    for key, value in defaults.items():
        setattr(permission, key, value)
    return permission


def make_tile(**overrides) -> MagicMock:
    """Build a fresh mock dashboard Tile, visible to every User by default."""
    defaults = {
        "key": f"tile-{uuid.uuid4().hex[:8]}",
        "name": "Tile",
        "description": "Tile description",
        "icon": "star",
        "sort_order": 0,
        "permission_id": None,
        "required_role_id": None,
    }
    defaults.update(overrides)

    tile = MagicMock()
    for key, value in defaults.items():
        setattr(tile, key, value)
    return tile


def make_store_envelope(
    key: str = "p:c:k",
    data: JsonValue = None,
    version: int = 1,
    **meta_overrides,
) -> StoreEnvelope:
    """Build a fresh StoreEnvelope for the redis_store service/router tests.

    Extra kwargs (e.g. `type`, `tags`) override StoreMeta fields.
    """
    if data is None:
        data = {"x": 1}
    now = datetime.now(UTC)

    meta_defaults = {
        "key": key,
        "type": "json",
        "version": version,
        "created_at": now,
        "updated_at": now,
        "tags": [],
    }
    meta_defaults.update(meta_overrides)

    return StoreEnvelope(meta=StoreMeta.model_validate(meta_defaults), data=data)


def make_note_file(vault, rel: str, body: str = "Body\n", **props) -> str:
    """Write a note file into `vault` (a pathlib.Path) and return its raw text.

    Properties are written in the given order, one `key: value` line each (values via yaml-ish repr:
    pass strings that need quoting already quoted, e.g. requires='["[[A]]"]').
    """
    lines = [f"{k}: {v}" for k, v in props.items()]
    text = "---\n" + "".join(l + "\n" for l in lines) + "---\n" + body
    f = vault / rel
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
    return text


def make_tool_call_record(**overrides) -> ToolCallRecord:
    """A finished MCP tool call: `ok` by default, with a fresh trace ID."""
    defaults: dict[str, object] = {
        "tool": "brain_list_folders",
        "client_id": "client-1",
        "client_name": "Claude",
        "user_id": str(uuid.uuid4()),
        "duration_ms": 12.5,
        "outcome": "ok",
        "trace_id": uuid.uuid4().hex,
    }
    return ToolCallRecord(**{**defaults, **overrides})
