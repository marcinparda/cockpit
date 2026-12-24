"""Model standards: docs/standards/backend/models.md. Walks the ORM metadata of every model."""

import importlib
import pkgutil

import pytest
from sqlalchemy import DefaultClause, PrimaryKeyConstraint, Table, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapper
from sqlalchemy.sql.elements import TextClause

import src.services
from src.common.models import BaseModel, TimestampMixin
from src.core.database import Base


def _import_all_models() -> None:
    for module in pkgutil.walk_packages(src.services.__path__, "src.services."):
        if module.name.endswith(".models"):
            importlib.import_module(module.name)


_import_all_models()

MAPPERS = sorted(Base.registry.mappers, key=lambda m: m.class_.__qualname__)


def _ids(mappers: list[Mapper]) -> list[str]:
    return [m.class_.__qualname__ for m in mappers]


def _table(mapper: Mapper) -> Table:
    assert isinstance(mapper.local_table, Table)
    return mapper.local_table


def test_models_are_discovered():
    assert len(MAPPERS) >= 10


def test_every_table_has_a_model():
    modelled = {m.local_table for m in MAPPERS}
    orphans = sorted(t.name for t in Base.metadata.tables.values() if t not in modelled)
    assert orphans == []


@pytest.mark.parametrize("mapper", MAPPERS, ids=_ids(MAPPERS))
def test_primary_key_is_a_single_uuid(mapper: Mapper):
    pk = list(_table(mapper).primary_key.columns)
    assert [c.name for c in pk] == ["id"], f"{mapper.class_.__name__}: primary key must be one `id` column"
    assert isinstance(pk[0].type, PG_UUID), f"{mapper.class_.__name__}: `id` must be a UUID"


@pytest.mark.parametrize("mapper", MAPPERS, ids=_ids(MAPPERS))
def test_id_default_is_uuid_generate_v4(mapper: Mapper):
    default = _table(mapper).columns["id"].server_default
    assert isinstance(default, DefaultClause) and isinstance(default.arg, TextClause), (
        f"{mapper.class_.__name__}: `id` server default must be text('uuid_generate_v4()')"
    )
    assert str(default.arg) == "uuid_generate_v4()", (
        f"{mapper.class_.__name__}: `id` server default is {str(default.arg)!r}, not 'uuid_generate_v4()'"
    )


@pytest.mark.parametrize("mapper", MAPPERS, ids=_ids(MAPPERS))
def test_model_uses_shared_base_and_timestamps(mapper: Mapper):
    cls = mapper.class_
    assert issubclass(cls, BaseModel), f"{cls.__name__} must inherit BaseModel"
    assert issubclass(cls, TimestampMixin)
    columns = _table(mapper).columns
    for name in ("created_at", "updated_at"):
        assert name in columns, f"{cls.__name__} is missing {name}"
        assert not columns[name].nullable, f"{cls.__name__}.{name} must be NOT NULL"


def _is_indexed(table: Table, column_name: str) -> bool:
    """True when the column leads an index, a unique constraint or the primary key."""
    column = table.columns[column_name]
    if column.index or column.unique:
        return True
    leading_indexes = (next(iter(index.columns)) for index in table.indexes)
    leading_constraints = (
        next(iter(c.columns)) for c in table.constraints if isinstance(c, (UniqueConstraint, PrimaryKeyConstraint))
    )
    return any(first is column for first in (*leading_indexes, *leading_constraints))


def test_every_foreign_key_column_is_indexed():
    unindexed = sorted(
        f"{table.name}.{fk.parent.name}"
        for table in Base.metadata.tables.values()
        for fk in table.foreign_keys
        if not _is_indexed(table, fk.parent.name)
    )
    assert unindexed == []
