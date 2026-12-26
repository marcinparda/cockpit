"""The SQL of the Year Goals repository, compiled: the route tests replace the repository with a fake."""

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.dialects import postgresql

from src.services.year_goals import repository


@pytest.mark.parametrize(("delta", "first_amount"), [(1, 1), (-1, 0)])
async def test_add_to_month_changes_the_amount_in_one_statement(delta, first_amount):
    db = AsyncMock()
    goal = SimpleNamespace(id=uuid.uuid4())

    await repository.add_to_month(db, goal, 3, delta)  # type: ignore[arg-type]

    db.execute.assert_awaited_once()
    compiled = db.execute.await_args.args[0].compile(dialect=postgresql.dialect())
    sql = " ".join(str(compiled).split())
    assert compiled.params["amount"] == first_amount
    assert "ON CONFLICT (goal_id, month) DO UPDATE SET" in sql
    assert "greatest(%(greatest_1)s, year_goal_months.amount + %(amount_1)s)" in sql
    assert (compiled.params["greatest_1"], compiled.params["amount_1"]) == (0, delta)
    db.refresh.assert_awaited_once_with(goal)
