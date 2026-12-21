"""Every migration is reversible: `downgrade()` does more than `pass`."""

import ast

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
