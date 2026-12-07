"""Reading JSON-shaped service results (`JsonMap`/`JsonValue`) in test assertions."""

from typing import Any

from src.services.brain.json_types import JsonValue


def untyped_json(value: JsonValue) -> Any:
    """Return `value` unchanged, typed `Any`, so assertions can index, iterate and `len()` it at any depth.

    Any: a test asserts on the result's shape and values, and mypy cannot follow the recursive JsonValue union
    through nested reads without an isinstance at every level. The service call that produced the value stays checked.
    """
    return value
