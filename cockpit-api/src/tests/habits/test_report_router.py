"""HTTP tests for GET /api/v1/habits/report."""

import uuid
from datetime import date
from unittest.mock import AsyncMock, patch

from httpx import AsyncClient

from src.services.habits.models import HabitSchedule
from src.tests.factories import make_habit

URL = "/api/v1/habits/report"


def _patches(habits):
    base = "src.services.habits.service.repository."
    return (
        patch(base + "get_settings", AsyncMock(return_value=None)),
        patch(base + "list_habits", AsyncMock(return_value=habits)),
        patch(base + "get_all_logged_dates_for_user", AsyncMock(return_value={})),
        patch(base + "get_all_freeze_dates_for_user", AsyncMock(return_value={})),
        patch(base + "list_entries_for_user", AsyncMock(return_value=[])),
    )


class TestHabitReportEndpoint:
    async def test_returns_the_report(self, admin_client: AsyncClient):
        habit = make_habit(
            id=uuid.uuid4(),
            name="Run",
            icon="Running",
            color=None,
            target_value=None,
            target_unit=None,
            archived_at=None,
            schedules=[HabitSchedule(start_date=date(2026, 5, 1), interval_days=1)],
        )
        p = _patches([habit])
        with p[0], p[1], p[2], p[3], p[4]:
            response = await admin_client.get(URL, params={"from": "2026-05-01", "to": "2026-05-02"})

        assert response.status_code == 200
        body = response.json()
        assert body["from_date"] == "2026-05-01"
        assert body["previous_from_date"] == "2026-04-29"
        assert body["summary"] == {
            "done": 0,
            "due": 2,
            "rate": 0.0,
            "previous_rate": None,
            "change_pp": None,
            "perfect_days": 0,
        }
        assert [(h["name"], h["due"], h["is_new"]) for h in body["habits"]] == [("Run", 2, True)]

    async def test_to_before_from_returns_422(self, admin_client: AsyncClient):
        response = await admin_client.get(URL, params={"from": "2026-05-02", "to": "2026-05-01"})
        assert response.status_code == 422

    async def test_to_after_today_returns_422(self, admin_client: AsyncClient):
        with patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)):
            response = await admin_client.get(URL, params={"from": "2026-05-01", "to": "2999-01-01"})
        assert response.status_code == 422

    async def test_missing_params_return_422(self, admin_client: AsyncClient):
        assert (await admin_client.get(URL)).status_code == 422

    async def test_unauthenticated_returns_401(self, unauthenticated_client: AsyncClient):
        response = await unauthenticated_client.get(URL, params={"from": "2026-05-01", "to": "2026-05-02"})
        assert response.status_code == 401
