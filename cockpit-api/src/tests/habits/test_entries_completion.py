"""Tests for the entries-by-date-range endpoint and the shared completion rule."""

import uuid
from datetime import date
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient

from src.tests.factories import make_habit_entry


class TestListAllEntries:
    async def test_returns_entries_across_habits_with_habit_id(self, admin_client: AsyncClient, mock_admin_user):
        e1 = make_habit_entry(user_id=mock_admin_user.id, logged_at=date(2026, 5, 20), boolean_value=True)
        e2 = make_habit_entry(user_id=mock_admin_user.id, logged_at=date(2026, 5, 21), boolean_value=False)
        for e in (e1, e2):
            e.numeric_unit = None

        with patch(
            "src.services.habits.service.repository.list_entries_for_user",
            AsyncMock(return_value=[e2, e1]),
        ) as mocked:
            response = await admin_client.get(
                "/api/v1/habits/entries",
                params={"start_date": "2026-05-20", "end_date": "2026-05-21"},
            )

        assert response.status_code == 200
        body = response.json()
        assert [row["habit_id"] for row in body] == [str(e2.habit_id), str(e1.habit_id)]
        assert body[0]["boolean_value"] is False
        args = mocked.call_args.args
        assert args[1] == mock_admin_user.id
        assert args[2:] == (date(2026, 5, 20), date(2026, 5, 21))

    async def test_same_start_and_end_date_is_accepted(self, admin_client: AsyncClient):
        with patch(
            "src.services.habits.service.repository.list_entries_for_user",
            AsyncMock(return_value=[]),
        ):
            response = await admin_client.get(
                "/api/v1/habits/entries",
                params={"start_date": "2026-05-21", "end_date": "2026-05-21"},
            )
        assert response.status_code == 200
        assert response.json() == []

    async def test_end_before_start_returns_422(self, admin_client: AsyncClient):
        response = await admin_client.get(
            "/api/v1/habits/entries",
            params={"start_date": "2026-05-22", "end_date": "2026-05-21"},
        )
        assert response.status_code == 422

    async def test_missing_dates_returns_422(self, admin_client: AsyncClient):
        response = await admin_client.get("/api/v1/habits/entries")
        assert response.status_code == 422

    async def test_unauthenticated_returns_401(self, unauthenticated_client: AsyncClient):
        response = await unauthenticated_client.get(
            "/api/v1/habits/entries",
            params={"start_date": "2026-05-20", "end_date": "2026-05-21"},
        )
        assert response.status_code == 401

    async def test_query_is_scoped_to_user_and_inclusive_range(self):
        from sqlalchemy.dialects import postgresql

        from src.services.habits import repository

        db = AsyncMock()
        result = MagicMock()
        result.scalars.return_value.all.return_value = []
        db.execute = AsyncMock(return_value=result)

        await repository.list_entries_for_user(db, uuid.uuid4(), date(2026, 5, 20), date(2026, 5, 21))

        sql = str(db.execute.call_args.args[0].compile(dialect=postgresql.dialect()))
        assert "habit_entries.user_id =" in sql
        assert "habit_entries.logged_at >=" in sql
        assert "habit_entries.logged_at <=" in sql


class TestCompletionRuleInQueries:
    """Every completion query must exclude boolean 'not done' entries."""

    @pytest.mark.parametrize(
        "name,args",
        [
            ("get_logged_dates", (uuid.uuid4(), uuid.uuid4())),
            ("get_all_logged_dates_for_user", (uuid.uuid4(),)),
        ],
    )
    async def test_query_excludes_not_done_boolean_entries(self, name, args):
        from sqlalchemy.dialects import postgresql

        from src.services.habits import repository

        db = AsyncMock()
        result = MagicMock()
        result.all.return_value = []
        result.scalars.return_value.all.return_value = []
        result.scalar_one.return_value = 0
        db.execute = AsyncMock(return_value=result)

        await getattr(repository, name)(db, *args)

        sql = str(db.execute.call_args.args[0].compile(dialect=postgresql.dialect()))
        assert "boolean_value IS DISTINCT FROM false" in sql


class TestListHabitsEndpoint:
    async def test_returns_habits_with_status(self, admin_client: AsyncClient, mock_admin_user):
        from src.services.habits.schemas import HabitResponse

        habit = HabitResponse(
            id=uuid.uuid4(),
            user_id=mock_admin_user.id,
            name="Read",
            icon="book",
            type="boolean",
            schedule_interval_days=1,
            streak_mode="soft",
            is_archived=False,
            sort_order=0,
            best_streak=3,
            current_streak=2,
            category_name="Health",
        )
        with patch(
            "src.services.habits.service.list_habits_with_status",
            AsyncMock(return_value=[habit]),
        ) as mocked:
            response = await admin_client.get("/api/v1/habits", params={"archived": "all"})

        assert response.status_code == 200
        body = response.json()
        assert body[0]["current_streak"] == 2
        assert body[0]["category_name"] == "Health"
        assert mocked.call_args.kwargs["archived"] is None
