"""Every migration is reversible: `downgrade()` does more than `pass`."""

import ast
import importlib

from src.tests.architecture.sources import VERSIONS, parse

# Deployed before this rule with an empty downgrade(); deployed migrations are never changed
# (migrations-unchanged), so they stay as they are.
GRANDFATHERED = {
    "7e9a2c3b5d60_backfill_habit_archived_at.py",
    "f2b3c4d5e6f7_update_features_from_enum.py",
}


def _is_empty(body: list[ast.stmt]) -> bool:
    return all(isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant)) for s in body)


def test_every_migration_implements_downgrade() -> None:
    violations = []
    for path in sorted(VERSIONS.glob("*.py")):
        if path.name in GRANDFATHERED:
            continue
        downgrades = [n for n in parse(path).body if isinstance(n, ast.FunctionDef) and n.name == "downgrade"]
        if not downgrades or _is_empty(downgrades[0].body):
            violations.append(path.name)

    assert violations == []


def _app_imports(tree: ast.Module) -> list[ast.ImportFrom]:
    return [n for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and (n.module or "").startswith("src.")]


def test_every_app_import_in_a_migration_resolves() -> None:
    """Deployed migrations import app code and are never changed: moving that code must leave the import
    working (a failing import can drop into a silent fallback, as a1b2c3d4e5f6's plaintext hash does)."""
    broken = []
    for path in sorted(VERSIONS.glob("*.py")):
        for node in _app_imports(parse(path)):
            assert node.module is not None
            module = importlib.import_module(node.module)
            broken += [f"{path.name}: {node.module}.{a.name}" for a in node.names if not hasattr(module, a.name)]

    assert broken == []
