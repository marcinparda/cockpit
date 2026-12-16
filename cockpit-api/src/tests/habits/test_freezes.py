"""Streak freezes: the freeze endpoints, frozen-day Entry rejection, repository deletes and the reminder."""

import uuid
from datetime import UTC, date, datetime, time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.dialects import postgresql

from src.services.habits import push_notification_service as push
from src.services.habits import repository
from src.services.habits.models import HabitStreakFreeze, HabitStreakFreezeHabit
from src.tests.factories import make_habit

REPO = "src.services.habits.service.repository."
URL = "/api/v1/habits/freezes"


def _freeze(habit_ids, start=date(2026, 5, 10), end=date(2026, 5, 12), reason=None, user_id=None) -> HabitStreakFreeze:
    freeze = HabitStreakFreeze(user_id=user_id or uuid.uuid4(), start_date=start, end_date=end, reason=reason)
    freeze.id = uuid.uuid4()
    freeze.habit_links = [HabitStreakFreezeHabit(habit_id=h) for h in habit_ids]
    return freeze


def _body(habit_ids, start="2026-05-10", end="2026-05-12", reason=None):
    return {"start_date": start, "end_date": end, "habit_ids": [str(h) for h in habit_ids], "reason": reason}


@pytest.fixture
def habit(mock_admin_user):
    return make_habit(id=uuid.uuid4(), user_id=mock_admin_user.id, is_archived=False, name="Run")


async def _save_echo(db, freeze):
    freeze.id = freeze.id or uuid.uuid4()
    return freeze


class TestFreezeCreate:
    @pytest.mark.parametrize(
        ("start", "end"),
        [("2026-05-10", "2026-05-10"), ("2020-01-01", "2020-01-31"), ("2999-01-01", "2999-01-07")],
        ids=["one day", "past", "future"],
    )
    async def test_creates_a_freeze_for_any_range(self, admin_client: AsyncClient, habit, start, end):
        with (
            patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)),
            patch(REPO + "stage_freeze", AsyncMock()),
            patch(REPO + "delete_entries_in_range", AsyncMock()) as delete_entries,
            patch(REPO + "commit_freeze", AsyncMock(side_effect=_save_echo)) as commit,
        ):
            response = await admin_client.post(URL, json=_body([habit.id], start, end, reason="  trip "))

        assert response.status_code == 201
        body = response.json()
        assert (body["start_date"], body["end_date"], body["habit_ids"], body["reason"]) == (
            start,
            end,
            [str(habit.id)],
            "trip",
        )
        delete_entries.assert_awaited_once()
        commit.assert_awaited_once()

    async def test_end_before_start_is_rejected(self, admin_client: AsyncClient, habit):
        response = await admin_client.post(URL, json=_body([habit.id], "2026-05-12", "2026-05-10"))
        assert response.status_code == 422

    async def test_no_habits_is_rejected(self, admin_client: AsyncClient):
        assert (await admin_client.post(URL, json=_body([]))).status_code == 422

    async def test_archived_habit_cannot_be_added(self, admin_client: AsyncClient, habit):
        habit.is_archived = True
        with patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)):
            response = await admin_client.post(URL, json=_body([habit.id]))
        assert response.status_code == 422

    async def test_another_users_habit_is_not_found(self, admin_client: AsyncClient, habit):
        habit.user_id = uuid.uuid4()
        with patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)):
            response = await admin_client.post(URL, json=_body([habit.id]))
        assert response.status_code == 404

    async def test_there_is_no_cap_on_the_number_of_freezes(self, admin_client: AsyncClient, habit):
        with (
            patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)),
            patch(REPO + "stage_freeze", AsyncMock()),
            patch(REPO + "delete_entries_in_range", AsyncMock()),
            patch(REPO + "commit_freeze", AsyncMock(side_effect=_save_echo)),
        ):
            codes = [(await admin_client.post(URL, json=_body([habit.id]))).status_code for _ in range(4)]
        assert codes == [201] * 4


class TestFreezeUpdateDeleteList:
    async def test_list_returns_the_freezes(self, admin_client: AsyncClient, habit):
        freeze = _freeze([habit.id], reason="Trip")
        with patch(REPO + "list_freezes", AsyncMock(return_value=[freeze])):
            response = await admin_client.get(URL)
        assert response.status_code == 200
        assert response.json()[0]["reason"] == "Trip"

    async def test_update_changes_dates_habits_and_reason(self, admin_client: AsyncClient, habit, mock_admin_user):
        other = make_habit(id=uuid.uuid4(), user_id=mock_admin_user.id, is_archived=False, name="Read")
        freeze = _freeze([habit.id], user_id=mock_admin_user.id)
        habits = {habit.id: habit, other.id: other}
        with (
            patch(REPO + "get_freeze_by_id", AsyncMock(return_value=freeze)),
            patch(REPO + "get_habit_by_id", AsyncMock(side_effect=lambda _db, hid: habits[hid])),
            patch(REPO + "stage_freeze", AsyncMock()),
            patch(REPO + "delete_entries_in_range", AsyncMock()),
            patch(REPO + "commit_freeze", AsyncMock(side_effect=_save_echo)),
        ):
            response = await admin_client.put(
                f"{URL}/{freeze.id}", json=_body([other.id], "2026-05-09", "2026-05-20", "Flu")
            )
        assert response.status_code == 200
        assert response.json()["habit_ids"] == [str(other.id)]
        assert (response.json()["start_date"], response.json()["reason"]) == ("2026-05-09", "Flu")

    async def test_archived_habit_may_stay_on_a_freeze_that_names_it(
        self, admin_client: AsyncClient, habit, mock_admin_user
    ):
        habit.is_archived = True
        freeze = _freeze([habit.id], user_id=mock_admin_user.id)
        with (
            patch(REPO + "get_freeze_by_id", AsyncMock(return_value=freeze)),
            patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)),
            patch(REPO + "stage_freeze", AsyncMock()),
            patch(REPO + "delete_entries_in_range", AsyncMock()),
            patch(REPO + "commit_freeze", AsyncMock(side_effect=_save_echo)),
        ):
            response = await admin_client.put(f"{URL}/{freeze.id}", json=_body([habit.id], reason="x"))
        assert response.status_code == 200

    async def test_update_unknown_freeze_is_404(self, admin_client: AsyncClient, habit):
        with patch(REPO + "get_freeze_by_id", AsyncMock(return_value=None)):
            response = await admin_client.put(f"{URL}/{uuid.uuid4()}", json=_body([habit.id]))
        assert response.status_code == 404

    async def test_delete_removes_the_freeze(self, admin_client: AsyncClient, habit):
        freeze = _freeze([habit.id])
        with (
            patch(REPO + "get_freeze_by_id", AsyncMock(return_value=freeze)),
            patch(REPO + "delete_freeze", AsyncMock()) as delete,
        ):
            response = await admin_client.delete(f"{URL}/{freeze.id}")
        assert response.status_code == 204
        delete.assert_awaited_once()
        assert delete.call_args.args[1] is freeze


class TestEntryOnFrozenDay:
    async def test_upsert_on_a_frozen_day_is_rejected(self, admin_client: AsyncClient, habit):
        with (
            patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)),
            patch(REPO + "is_frozen", AsyncMock(return_value=True)),
            patch(REPO + "upsert_entry", AsyncMock()) as upsert,
        ):
            response = await admin_client.post(
                f"/api/v1/habits/{habit.id}/entries", json={"logged_at": "2026-05-11", "boolean_value": True}
            )
        assert response.status_code == 422
        assert "frozen" in response.json()["detail"]
        upsert.assert_not_awaited()


def _sql(db: AsyncMock) -> str:
    stmt = db.execute.call_args_list[-1].args[0]
    return str(stmt.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}))


class TestRepositoryDeletes:
    async def test_deletes_only_the_given_habits_entries_on_the_days(self, mock_db):
        habit_a, habit_b, user_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
        await repository.delete_entries_in_range(
            mock_db, user_id, [habit_a, habit_b], date(2026, 5, 10), date(2026, 5, 12)
        )

        sql = _sql(mock_db)
        assert sql.startswith("DELETE FROM habit_entries")
        assert str(habit_a) in sql and str(habit_b) in sql and str(user_id) in sql
        assert "2026-05-10" in sql and "2026-05-12" in sql

    async def test_deleting_freezes_without_habits(self, mock_db):
        await repository.delete_freezes_without_habits(mock_db, uuid.uuid4())
        sql = _sql(mock_db)
        assert sql.startswith("DELETE FROM habit_streak_freezes")
        assert "NOT (EXISTS" in sql
        mock_db.commit.assert_awaited()

    async def test_deleting_a_habit_then_cleans_up_empty_freezes(self, mock_db):
        from src.services.habits import service

        habit = make_habit(id=uuid.uuid4(), user_id=uuid.uuid4())
        with (
            patch(REPO + "get_habit_by_id", AsyncMock(return_value=habit)),
            patch(REPO + "delete_habit", AsyncMock()) as delete_habit,
            patch(REPO + "delete_freezes_without_habits", AsyncMock()) as cleanup,
        ):
            await service.delete_habit(mock_db, habit.id, habit.user_id)
        delete_habit.assert_awaited_once()
        cleanup.assert_awaited_once_with(mock_db, habit.user_id)


class TestReminderSkipsFrozenHabits:
    TODAY = date(2026, 5, 21)

    def _result(self, values=(), rows=()):
        result = MagicMock()
        result.scalars.return_value.all.return_value = list(values)
        result.all.return_value = list(rows)
        return result

    def _habit(self):
        h = MagicMock()
        h.id = uuid.uuid4()
        h.schedules = [MagicMock(start_date=date(2026, 1, 1), interval_days=1)]
        return h

    async def test_only_frozen_habits_incomplete_means_no_reminder(self, mock_db):
        frozen = self._habit()
        mock_db.execute = AsyncMock(
            side_effect=[self._result([frozen]), self._result(rows=[]), self._result([frozen.id])]
        )
        assert await push._has_incomplete_current_period(mock_db, uuid.uuid4(), self.TODAY) is False

    async def test_an_unfrozen_incomplete_habit_still_triggers_it(self, mock_db):
        frozen, open_ = self._habit(), self._habit()
        mock_db.execute = AsyncMock(
            side_effect=[self._result([frozen, open_]), self._result(rows=[]), self._result([frozen.id])]
        )
        assert await push._has_incomplete_current_period(mock_db, uuid.uuid4(), self.TODAY) is True

    async def test_user_with_only_frozen_incomplete_habits_gets_no_push(self, mock_db):
        frozen = self._habit()
        user_settings = MagicMock(
            user_id=uuid.uuid4(),
            notifications_enabled=True,
            push_subscription={"endpoint": "x"},
            reminder_time=time(9, 0),
            timezone="UTC",
            last_reminder_sent_on=None,
        )
        mock_db.execute = AsyncMock(
            side_effect=[
                self._result([user_settings]),
                self._result([frozen]),
                self._result(rows=[]),
                self._result([frozen.id]),
            ]
        )
        webpush = MagicMock()
        with patch.object(push, "settings") as cfg, patch.object(push, "webpush", webpush):
            cfg.VAPID_PRIVATE_KEY, cfg.VAPID_PUBLIC_KEY = "a", "b"
            await push.send_due_push_notifications(mock_db, now=datetime(2026, 5, 21, 9, 0, tzinfo=UTC))
        webpush.assert_not_called()
