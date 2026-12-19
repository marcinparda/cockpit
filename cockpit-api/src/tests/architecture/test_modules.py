"""Module-level backend standards (docs/standards/backend): cross-layer imports, service exceptions,
settings names and ORM column style."""

import ast
import re

from pydantic_settings import BaseSettings

from src.core.config import Settings, settings
from src.tests.architecture.sources import SRC, app_files, parse, where

LAYER_MODULE = re.compile(r"(^|_)(service|repository)$")
EXCEPTION_BASE = re.compile(r"(Exception|Error)$")


def test_cross_layer_imports_take_the_module() -> None:
    violations = []
    for path in app_files():
        for node in ast.walk(parse(path)):
            if isinstance(node, ast.ImportFrom) and node.module:
                last = node.module.rsplit(".", 1)[-1]
                if LAYER_MODULE.search(last):
                    names = ", ".join(alias.name for alias in node.names)
                    violations.append(f"{where(path, node)}: from {node.module} import {names}")

    assert violations == [], "import the service/repository module, not names from it"


def test_services_define_no_exception_classes() -> None:
    violations = []
    for path in app_files():
        if not path.name.endswith("service.py"):
            continue
        for node in ast.walk(parse(path)):
            if isinstance(node, ast.ClassDef) and any(EXCEPTION_BASE.search(ast.unparse(base)) for base in node.bases):
                violations.append(f"{where(path, node)}: class {node.name}")

    assert violations == [], "services raise HTTPException, never custom exceptions"


def test_settings_fields_are_upper_snake() -> None:
    assert issubclass(Settings, BaseSettings)
    assert isinstance(settings, Settings)
    bad = [name for name in Settings.model_fields if not re.fullmatch(r"[A-Z][A-Z0-9]*(_[A-Z0-9]+)*", name)]

    assert bad == []


def test_orm_columns_use_mapped_column() -> None:
    violations = []
    for path in SRC.rglob("models.py"):
        for node in ast.walk(parse(path)):
            if (
                isinstance(node, ast.Assign)
                and isinstance(node.value, ast.Call)
                and ast.unparse(node.value.func).endswith("mapped_column")
            ):
                violations.append(f"{where(path, node)}: mapped_column() without a Mapped[T] annotation")
            if isinstance(node, ast.Call):
                func = node.func
                name = func.id if isinstance(func, ast.Name) else func.attr if isinstance(func, ast.Attribute) else ""
                if name == "Column":
                    violations.append(where(path, node))

    assert violations == [], "use Mapped[T] = mapped_column(...), not Column()"
