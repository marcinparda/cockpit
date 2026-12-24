"""Every migration is reversible: `downgrade()` does more than `pass`, unless it only merges heads."""

import ast
import importlib

import pytest

from src.tests.architecture.sources import VERSIONS, parse

# Deployed before this rule with an empty downgrade(); deployed migrations are never changed
# (migrations-unchanged), so they stay as they are.
GRANDFATHERED = {
    "7e9a2c3b5d60_backfill_habit_archived_at.py",
    "f2b3c4d5e6f7_update_features_from_enum.py",
}


def _is_empty(body: list[ast.stmt]) -> bool:
    return all(isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant)) for s in body)


def _function(tree: ast.Module, name: str) -> ast.FunctionDef | None:
    return next((n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == name), None)


def _only_merges_heads(tree: ast.Module) -> bool:
    """Several parents and an empty `upgrade()`: there is nothing to reverse."""
    has_several_parents = any(
        isinstance(n, ast.AnnAssign)
        and isinstance(n.target, ast.Name)
        and n.target.id == "down_revision"
        and isinstance(n.value, ast.Tuple)
        and len(n.value.elts) > 1
        for n in tree.body
    )
    upgrade = _function(tree, "upgrade")
    return has_several_parents and upgrade is not None and _is_empty(upgrade.body)


def _implements_downgrade(tree: ast.Module) -> bool:
    downgrade = _function(tree, "downgrade")
    return downgrade is not None and (not _is_empty(downgrade.body) or _only_merges_heads(tree))


def test_every_migration_implements_downgrade() -> None:
    violations = [
        path.name
        for path in sorted(VERSIONS.glob("*.py"))
        if path.name not in GRANDFATHERED and not _implements_downgrade(parse(path))
    ]

    assert violations == []


@pytest.mark.parametrize(
    ("down_revision", "upgrade", "allowed"),
    [
        ('("a", "b")', "pass", True),
        ('("a", "b")', "op.drop_table('t')", False),
        ('"a"', "pass", False),
    ],
)
def test_only_a_pure_merge_may_have_an_empty_downgrade(down_revision: str, upgrade: str, allowed: bool) -> None:
    source = (
        f"down_revision: object = {down_revision}\n"
        f"def upgrade() -> None:\n    {upgrade}\n"
        "def downgrade() -> None:\n    pass\n"
    )

    assert _implements_downgrade(ast.parse(source)) is allowed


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
