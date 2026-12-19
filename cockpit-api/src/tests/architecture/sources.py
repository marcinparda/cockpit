"""Parsed application sources the architecture tests walk."""

import ast
from collections.abc import Iterator
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[3]
SRC = API_ROOT / "src"
TESTS = SRC / "tests"
VERSIONS = API_ROOT / "alembic" / "versions"


def app_files() -> Iterator[Path]:
    """Every application module (tests excluded)."""
    for path in sorted(SRC.rglob("*.py")):
        if TESTS not in path.parents:
            yield path


def parse(path: Path) -> ast.Module:
    return ast.parse(path.read_text(), filename=str(path))


def where(path: Path, node: ast.AST) -> str:
    return f"{path.relative_to(API_ROOT)}:{getattr(node, 'lineno', 0)}"
