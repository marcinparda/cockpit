"""Every migration is reversible: `downgrade()` does more than `pass`."""

import ast

from src.tests.architecture.sources import VERSIONS, parse


def _is_empty(body: list[ast.stmt]) -> bool:
    return all(isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant)) for s in body)


def test_every_migration_implements_downgrade() -> None:
    violations = []
    for path in sorted(VERSIONS.glob("*.py")):
        downgrades = [n for n in parse(path).body if isinstance(n, ast.FunctionDef) and n.name == "downgrade"]
        if not downgrades or _is_empty(downgrades[0].body):
            violations.append(path.name)

    assert violations == []
