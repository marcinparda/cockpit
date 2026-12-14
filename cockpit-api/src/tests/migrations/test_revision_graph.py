"""The Alembic revision graph stays one line: unique revision ids and a single head.

`alembic upgrade head` fails on more than one head, which only shows up when a stack boots.
"""

import ast
from collections import Counter
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

API_ROOT = Path(__file__).resolve().parents[3]
VERSIONS = API_ROOT / "alembic" / "versions"


def _revision_id(path: Path) -> str:
    for node in ast.parse(path.read_text()).body:
        if isinstance(node, ast.AnnAssign | ast.Assign):
            targets = [node.target] if isinstance(node, ast.AnnAssign) else node.targets
            if any(isinstance(t, ast.Name) and t.id == "revision" for t in targets):
                assert isinstance(node.value, ast.Constant)
                return str(node.value.value)
    raise AssertionError(f"{path.name} has no revision id")


def test_revision_ids_are_unique() -> None:
    ids = Counter(_revision_id(path) for path in VERSIONS.glob("*.py"))

    assert [rev for rev, count in ids.items() if count > 1] == []


def test_single_head() -> None:
    config = Config(str(API_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(API_ROOT / "alembic"))

    assert len(ScriptDirectory.from_config(config).get_heads()) == 1
