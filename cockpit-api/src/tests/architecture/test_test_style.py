"""Tests rely on `asyncio_mode = auto`: no `@pytest.mark.asyncio` markers."""

import ast

from src.tests.architecture.sources import TESTS, parse, where


def test_no_redundant_asyncio_markers() -> None:
    violations = []
    for path in sorted(TESTS.rglob("*.py")):
        for node in ast.walk(parse(path)):
            if (
                isinstance(node, ast.Attribute)
                and node.attr == "asyncio"
                and ast.unparse(node) == "pytest.mark.asyncio"
            ):
                violations.append(where(path, node))

    assert violations == []
