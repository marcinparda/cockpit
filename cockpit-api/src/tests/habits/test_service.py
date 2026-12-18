"""Tests for habits service — covers CRUD paths, stats, category, settings, and user scoping."""

import uuid
from datetime import UTC, date, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from src.services.habits import service
from src.tests.factories import make_habit as _make_habit_factory
from src.tests.factories import make_habit_entry

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_habit(habit_id: uuid.UUID, user_id: uuid.UUID, habit_type: str = "boolean") -> MagicMock:
    return _make_habit_factory(id=habit_id, user_id=user_id, type=habit_type)


# ---------------------------------------------------------------------------
# _get_habit_or_404 — user scoping
# ---------------------------------------------------------------------------


class TestGetHabitOr404:
    async def test_returns_404_when_habit_belongs_to_other_user(self, mock_db):
        """A habit that exists but belongs to a different user returns 404."""
        habit_id = uuid.uuid4()
        requesting_user_id = uuid.uuid4()
        other_user_id = uuid.uuid4()

        mock_habit = _make_habit(habit_id, other_user_id)

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.get_habit(mock_db, habit_id, requesting_user_id)

        assert exc_info.value.status_code == 404

    async def test_returns_404_when_habit_does_not_exist(self, mock_db):
        """A non-existent habit returns 404."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=None),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.get_habit(mock_db, habit_id, user_id)

        assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# create_habit / update_habit / delete_habit
# ---------------------------------------------------------------------------


class TestHabitCRUD:
    async def test_create_habit_returns_persisted_habit(self, mock_db):
        """create_habit calls repository and returns the saved habit."""
        user_id = uuid.uuid4()
        mock_created = MagicMock()
        mock_created.id = uuid.uuid4()

        data = MagicMock()
        data.name = "Read"
        data.icon = "book"
        data.type = "boolean"
        data.color = "#aabbcc"
        data.schedule_interval_days = 7
        data.target_value = None
        data.target_unit = None
        data.streak_mode = "soft"
        data.category_id = None
        data.sort_order = 0

        with (
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch(
                "src.services.habits.service.repository.create_habit",
                AsyncMock(return_value=mock_created),
            ),
        ):
            result = await service.create_habit(mock_db, user_id, data)

        assert result is mock_created

    async def test_update_habit_applies_fields_and_saves(self, mock_db):
        """update_habit sets fields on the habit and calls repository.update_habit."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)
        mock_updated = MagicMock()

        data = MagicMock()
        data.model_dump = MagicMock(return_value={"name": "New Name"})

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.update_habit",
                AsyncMock(return_value=mock_updated),
            ),
        ):
            result = await service.update_habit(mock_db, habit_id, user_id, data)

        assert result is mock_updated

    async def test_delete_habit_calls_repository_delete(self, mock_db):
        """delete_habit fetches the habit and calls repository.delete_habit."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.delete_habit",
                AsyncMock(),
            ) as mock_delete,
        ):
            await service.delete_habit(mock_db, habit_id, user_id)

        mock_delete.assert_called_once()


# ---------------------------------------------------------------------------
# delete_entry — entry not found
# ---------------------------------------------------------------------------


class TestDeleteEntry:
    async def test_delete_entry_returns_404_when_entry_missing(self, mock_db):
        """delete_entry raises 404 when the entry does not exist."""
        habit_id = uuid.uuid4()
        entry_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.get_entry_by_id",
                AsyncMock(return_value=None),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.delete_entry(mock_db, habit_id, entry_id, user_id)

        assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# Category CRUD
# ---------------------------------------------------------------------------


class TestCategoryCRUD:
    async def test_update_category_returns_404_when_category_missing(self, mock_db):
        """update_category raises 404 when category does not exist."""
        category_id = uuid.uuid4()
        user_id = uuid.uuid4()
        data = MagicMock()

        with (
            patch(
                "src.services.habits.service.repository.get_category_by_id",
                AsyncMock(return_value=None),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.update_category(mock_db, category_id, user_id, data)

        assert exc_info.value.status_code == 404

    async def test_delete_category_returns_404_when_category_missing(self, mock_db):
        """delete_category raises 404 when category does not exist."""
        category_id = uuid.uuid4()
        user_id = uuid.uuid4()

        with (
            patch(
                "src.services.habits.service.repository.get_category_by_id",
                AsyncMock(return_value=None),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.delete_category(mock_db, category_id, user_id)

        assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------


class TestSettings:
    async def test_get_settings_creates_defaults_when_missing(self, mock_db):
        """get_settings calls upsert_settings when no settings row exists."""
        user_id = uuid.uuid4()
        default_settings = MagicMock()

        with (
            patch(
                "src.services.habits.service.repository.get_settings",
                AsyncMock(return_value=None),
            ),
            patch(
                "src.services.habits.service.repository.upsert_settings",
                AsyncMock(return_value=default_settings),
            ) as mock_upsert,
        ):
            result = await service.get_settings(mock_db, user_id)

        mock_upsert.assert_called_once()
        assert result is default_settings

    async def test_update_settings_delegates_to_repository(self, mock_db):
        """update_settings passes kwargs from model_dump to repository.upsert_settings."""
        user_id = uuid.uuid4()
        updated = MagicMock()
        data = MagicMock()
        data.model_dump = MagicMock(return_value={"notification_enabled": True})

        with patch(
            "src.services.habits.service.repository.upsert_settings",
            AsyncMock(return_value=updated),
        ):
            result = await service.update_settings(mock_db, user_id, data)

        assert result is updated


# ---------------------------------------------------------------------------
# Remaining service paths for coverage
# ---------------------------------------------------------------------------


class TestRemainingPaths:
    async def test_list_habits_delegates_to_repository(self, mock_db):
        """list_habits returns whatever repository.list_habits returns."""
        user_id = uuid.uuid4()
        mock_habits = [MagicMock()]

        with patch(
            "src.services.habits.service.repository.list_habits",
            AsyncMock(return_value=mock_habits),
        ):
            result = await service.list_habits(mock_db, user_id)

        assert result is mock_habits

    async def test_list_entries_delegates_to_repository(self, mock_db):
        """list_entries fetches habit for ownership check then lists entries."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)
        mock_entries = [MagicMock()]

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.list_entries",
                AsyncMock(return_value=mock_entries),
            ),
        ):
            result = await service.list_entries(mock_db, habit_id, user_id)

        assert result is mock_entries

    async def test_get_streak_returns_streak_response(self, mock_db):
        """get_streak returns a StreakResponse with calculated values."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch(
                "src.services.habits.service.repository.get_logged_dates",
                AsyncMock(return_value=[]),
            ),
            patch(
                "src.services.habits.service.repository.get_frozen_dates_for_habit",
                AsyncMock(return_value=[]),
            ),
        ):
            result = await service.get_streak(mock_db, habit_id, user_id)

        assert result.current_streak == 0
        assert result.best_streak == 0

    async def test_list_categories_delegates_to_repository(self, mock_db):
        """list_categories returns whatever repository.list_categories returns."""
        user_id = uuid.uuid4()
        mock_cats = [MagicMock()]

        with patch(
            "src.services.habits.service.repository.list_categories",
            AsyncMock(return_value=mock_cats),
        ):
            result = await service.list_categories(mock_db, user_id)

        assert result is mock_cats

    async def test_create_category_returns_persisted_category(self, mock_db):
        """create_category creates a HabitCategory and calls repository.create_category."""
        user_id = uuid.uuid4()
        mock_created = MagicMock()
        data = MagicMock()
        data.name = "Health"
        data.color = "#aabbcc"
        data.sort_order = 0

        with patch(
            "src.services.habits.service.repository.create_category",
            AsyncMock(return_value=mock_created),
        ):
            result = await service.create_category(mock_db, user_id, data)

        assert result is mock_created

    async def test_update_category_success_path(self, mock_db):
        """update_category updates fields and persists when category exists."""
        category_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_category = MagicMock()
        mock_updated = MagicMock()

        data = MagicMock()
        data.name = "Updated"
        data.color = "#112233"
        data.sort_order = 1

        with (
            patch(
                "src.services.habits.service.repository.get_category_by_id",
                AsyncMock(return_value=mock_category),
            ),
            patch(
                "src.services.habits.service.repository.update_category",
                AsyncMock(return_value=mock_updated),
            ),
        ):
            result = await service.update_category(mock_db, category_id, user_id, data)

        assert result is mock_updated

    async def test_list_presets_delegates_to_repository(self, mock_db):
        """list_presets returns whatever repository.list_presets returns."""
        mock_presets = [MagicMock(), MagicMock()]

        with patch(
            "src.services.habits.service.repository.list_presets",
            AsyncMock(return_value=mock_presets),
        ):
            result = await service.list_presets(mock_db)

        assert result is mock_presets

    async def test_validate_entry_type_text_value_not_allowed_for_boolean(self, mock_db):
        """Providing text_value for a boolean habit raises HTTP 422."""
        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id, "boolean")

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.upsert_entry(mock_db, habit_id, user_id, date.today(), text_value="hello")

        assert exc_info.value.status_code == 422

    async def test_delete_entry_success_path(self, mock_db):
        """delete_entry calls repository.delete_entry when entry exists."""
        habit_id = uuid.uuid4()
        entry_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_habit = _make_habit(habit_id, user_id)
        mock_entry = MagicMock()

        mock_delete = AsyncMock()
        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.get_entry_by_id",
                AsyncMock(return_value=mock_entry),
            ),
            patch(
                "src.services.habits.service.repository.delete_entry",
                mock_delete,
            ),
        ):
            await service.delete_entry(mock_db, habit_id, entry_id, user_id)

        mock_delete.assert_called_once_with(mock_db, mock_entry)

    async def test_delete_category_success_path(self, mock_db):
        """delete_category calls repository.delete_category when category exists."""
        category_id = uuid.uuid4()
        user_id = uuid.uuid4()
        mock_category = MagicMock()

        mock_delete = AsyncMock()
        with (
            patch(
                "src.services.habits.service.repository.get_category_by_id",
                AsyncMock(return_value=mock_category),
            ),
            patch(
                "src.services.habits.service.repository.delete_category",
                mock_delete,
            ),
        ):
            await service.delete_category(mock_db, category_id, user_id)

        mock_delete.assert_called_once_with(mock_db, mock_category)

    async def test_upsert_entry_updates_best_streak_when_improved(self, mock_db):
        """upsert_entry calls update_habit_best_streak when the new streak exceeds stored best."""

        habit_id = uuid.uuid4()
        user_id = uuid.uuid4()
        # The service reads "today" in the user's time zone (UTC here, no settings): pin the clock
        # late in the UTC day, when the machine's local date may already be tomorrow.
        today = _LATE_UTC.date()
        logged_at = today

        mock_habit = _make_habit(habit_id, user_id)
        mock_habit.best_streak = 0  # current stored best
        mock_habit.schedules = [MagicMock(start_date=today - timedelta(days=30), interval_days=1)]
        mock_entry = MagicMock()

        # Provide a logged date so calculate_streak returns current_streak = 1
        logged_dates = [today]

        mock_update_best_streak = AsyncMock(return_value=mock_habit)

        with (
            patch(
                "src.services.habits.service.repository.get_habit_by_id",
                AsyncMock(return_value=mock_habit),
            ),
            patch(
                "src.services.habits.service.repository.upsert_entry",
                AsyncMock(return_value=mock_entry),
            ),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch("src.services.habits.service.repository.is_frozen", AsyncMock(return_value=False)),
            patch(
                "src.services.habits.service.repository.get_logged_dates",
                AsyncMock(return_value=logged_dates),
            ),
            patch(
                "src.services.habits.service.repository.get_frozen_dates_for_habit",
                AsyncMock(return_value=[]),
            ),
            patch(
                "src.services.habits.service.repository.update_habit_best_streak",
                mock_update_best_streak,
            ),
            _freeze_now(_LATE_UTC),
        ):
            result = await service.upsert_entry(mock_db, habit_id, user_id, logged_at, boolean_value=True)

        assert result is mock_entry
        mock_update_best_streak.assert_called_once()


# ---------------------------------------------------------------------------
# Schedules: creation day and Schedule changes
# ---------------------------------------------------------------------------

# 2026-05-21 23:30 UTC is already 2026-05-22 in Warsaw (UTC+2).
_LATE_UTC = datetime(2026, 5, 21, 23, 30, tzinfo=UTC)


def _freeze_now(moment: datetime):
    class _FrozenDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return moment.astimezone(tz)

    return patch("src.services.habits.service.datetime", _FrozenDatetime)


def _create_data(interval: int = 7) -> MagicMock:
    data = MagicMock()
    data.schedule_interval_days = interval
    for field in ("target_value", "target_unit", "category_id", "color"):
        setattr(data, field, None)
    data.name, data.icon, data.type, data.streak_mode, data.sort_order = "Read", "book", "boolean", "soft", 0
    return data


class TestCreationSchedule:
    @pytest.mark.parametrize(
        ("timezone", "expected"),
        [(None, date(2026, 5, 21)), ("UTC", date(2026, 5, 21)), ("Europe/Warsaw", date(2026, 5, 22))],
    )
    async def test_first_schedule_starts_on_creation_day_in_settings_timezone(self, mock_db, timezone, expected):
        user_settings = MagicMock(timezone=timezone) if timezone else None
        create = AsyncMock(side_effect=lambda db, habit: habit)
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=user_settings)),
            patch("src.services.habits.service.repository.create_habit", create),
        ):
            habit = await service.create_habit(mock_db, uuid.uuid4(), _create_data(7))

        assert [(s.start_date, s.interval_days) for s in habit.schedules] == [(expected, 7)]
        assert habit.created_on == expected
        assert habit.schedule_interval_days == 7


class TestScheduleChange:
    async def _update(self, mock_db, schedules, interval):
        from src.services.habits.models import HabitSchedule

        habit = _make_habit(uuid.uuid4(), uuid.uuid4())
        habit.schedules = [HabitSchedule(start_date=d, interval_days=n) for d, n in schedules]
        data = MagicMock()
        data.model_dump = MagicMock(return_value={"schedule_interval_days": interval})
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_habit_by_id", AsyncMock(return_value=habit)),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch("src.services.habits.service.repository.update_habit", AsyncMock(side_effect=lambda db, h: h)),
        ):
            await service.update_habit(mock_db, habit.id, habit.user_id, data)
        return [(s.start_date, s.interval_days) for s in habit.schedules]

    async def test_change_starts_a_new_schedule_today(self, mock_db):
        result = await self._update(mock_db, [(date(2026, 5, 1), 7)], 3)
        assert result == [(date(2026, 5, 1), 7), (date(2026, 5, 21), 3)]

    async def test_several_changes_on_one_day_collapse_into_the_last(self, mock_db):
        result = await self._update(mock_db, [(date(2026, 5, 1), 7), (date(2026, 5, 21), 3)], 5)
        assert result == [(date(2026, 5, 1), 7), (date(2026, 5, 21), 5)]

    async def test_change_on_creation_day_replaces_first_schedule(self, mock_db):
        result = await self._update(mock_db, [(date(2026, 5, 21), 7)], 2)
        assert result == [(date(2026, 5, 21), 2)]

    async def test_same_interval_is_not_a_change(self, mock_db):
        result = await self._update(mock_db, [(date(2026, 5, 1), 7)], 7)
        assert result == [(date(2026, 5, 1), 7)]

    async def test_changing_back_on_the_same_day_leaves_no_change(self, mock_db):
        result = await self._update(mock_db, [(date(2026, 5, 1), 7), (date(2026, 5, 21), 3)], 7)
        assert result == [(date(2026, 5, 1), 7)]


class TestStreakUsesUserToday:
    async def test_get_streak_counts_the_period_of_the_users_local_day(self, mock_db):
        """Created after local midnight (UTC+2) while the server is still on the previous UTC day."""
        from src.services.habits.models import HabitSchedule

        habit = _make_habit(uuid.uuid4(), uuid.uuid4())
        habit.schedules = [HabitSchedule(start_date=date(2026, 5, 22), interval_days=1)]
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_habit_by_id", AsyncMock(return_value=habit)),
            patch(
                "src.services.habits.service.repository.get_settings",
                AsyncMock(return_value=MagicMock(timezone="Europe/Warsaw")),
            ),
            patch(
                "src.services.habits.service.repository.get_logged_dates", AsyncMock(return_value=[date(2026, 5, 22)])
            ),
            patch("src.services.habits.service.repository.get_frozen_dates_for_habit", AsyncMock(return_value=[])),
        ):
            result = await service.get_streak(mock_db, habit.id, habit.user_id)

        assert result.current_streak == 1


class TestArchivedAt:
    async def _update(self, mock_db, *, was_archived, archived_at, change):
        habit = _make_habit(uuid.uuid4(), uuid.uuid4())
        habit.is_archived = was_archived
        habit.archived_at = archived_at
        data = MagicMock()
        data.model_dump = MagicMock(return_value=change)
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_habit_by_id", AsyncMock(return_value=habit)),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch("src.services.habits.service.repository.update_habit", AsyncMock(side_effect=lambda db, h: h)),
        ):
            await service.update_habit(mock_db, habit.id, habit.user_id, data)
        return habit

    async def test_archiving_sets_today(self, mock_db):
        habit = await self._update(mock_db, was_archived=False, archived_at=None, change={"is_archived": True})
        assert habit.archived_at == date(2026, 5, 21)

    async def test_unarchiving_clears_it(self, mock_db):
        habit = await self._update(
            mock_db, was_archived=True, archived_at=date(2026, 5, 1), change={"is_archived": False}
        )
        assert habit.archived_at is None

    async def test_archiving_an_archived_habit_keeps_its_day(self, mock_db):
        habit = await self._update(
            mock_db, was_archived=True, archived_at=date(2026, 5, 1), change={"is_archived": True}
        )
        assert habit.archived_at == date(2026, 5, 1)


class TestGetReport:
    async def test_to_after_today_is_422(self, mock_db):
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            pytest.raises(HTTPException) as exc_info,
        ):
            await service.get_report(mock_db, uuid.uuid4(), date(2026, 5, 1), date(2026, 5, 22))
        assert exc_info.value.status_code == 422

    async def test_from_after_to_is_422(self, mock_db):
        with pytest.raises(HTTPException) as exc_info:
            await service.get_report(mock_db, uuid.uuid4(), date(2026, 5, 10), date(2026, 5, 9))
        assert exc_info.value.status_code == 422

    async def test_lists_archived_habits_and_reports(self, mock_db):
        with (
            _freeze_now(_LATE_UTC),
            patch("src.services.habits.service.repository.get_settings", AsyncMock(return_value=None)),
            patch("src.services.habits.service.repository.list_habits", AsyncMock(return_value=[])) as list_habits,
            patch("src.services.habits.service.repository.get_all_logged_dates_for_user", AsyncMock(return_value={})),
            patch("src.services.habits.service.repository.get_frozen_dates_by_habit", AsyncMock(return_value={})),
            patch("src.services.habits.service.repository.list_entries_for_user", AsyncMock(return_value=[])),
        ):
            report = await service.get_report(mock_db, uuid.uuid4(), date(2026, 5, 1), date(2026, 5, 21))
        assert list_habits.call_args.kwargs["archived"] is None
        assert report.habits == [] and report.summary.perfect_days == 0


def _listable_habit(user_id: uuid.UUID, **overrides) -> MagicMock:
    """A mock Habit carrying every field HabitResponse reads."""
    fields = {
        "user_id": user_id,
        "name": "Read",
        "icon": "book",
        "type": "boolean",
        "color": None,
        "schedule_interval_days": 1,
        "created_on": date(2026, 5, 1),
        "schedules": [],
        "target_value": None,
        "target_unit": None,
        "category_id": None,
        "is_archived": False,
        "archived_at": None,
        "sort_order": 0,
        "today_entry": None,
        "category_name": None,
        "current_streak": 0,
    }
    fields.update(overrides)
    return _make_habit_factory(**fields)


def _patch_list_reads(habits, *, today_entries=None, categories=(), logged=None, frozen=None, tz=None):
    repo = "src.services.habits.service.repository."
    settings = MagicMock(timezone=tz) if tz else None
    list_habits = AsyncMock(return_value=habits)
    get_today = AsyncMock(return_value=today_entries or {})
    patches = [
        patch(repo + "list_habits", list_habits),
        patch(repo + "get_today_entries_by_habit", get_today),
        patch(repo + "list_categories", AsyncMock(return_value=list(categories))),
        patch(repo + "get_all_logged_dates_for_user", AsyncMock(return_value=logged or {})),
        patch(repo + "get_frozen_dates_by_habit", AsyncMock(return_value=frozen or {})),
        patch(repo + "get_settings", AsyncMock(return_value=settings)),
    ]
    return patches, list_habits, get_today


class TestListHabitsWithStatus:
    async def _run(self, mock_db, user_id, habits, archived=False, **reads):
        patches, list_habits, get_today = _patch_list_reads(habits, **reads)
        for p in patches:
            p.start()
        try:
            result = await service.list_habits_with_status(mock_db, user_id, archived=archived)
        finally:
            patch.stopall()
        return result, list_habits, get_today

    async def test_habit_with_todays_entry_gets_it_and_one_without_gets_none(self, mock_db):
        user_id = uuid.uuid4()
        with_entry = _listable_habit(user_id)
        without = _listable_habit(user_id)
        entry = make_habit_entry(
            habit_id=with_entry.id, user_id=user_id, logged_at=date(2026, 5, 21), boolean_value=True, numeric_unit=None
        )

        result, _, _ = await self._run(mock_db, user_id, [with_entry, without], today_entries={with_entry.id: entry})

        assert result[0].today_entry is not None
        assert result[0].today_entry.id == entry.id
        assert result[1].today_entry is None

    async def test_category_name_is_set_only_for_habits_in_a_category(self, mock_db):
        user_id = uuid.uuid4()
        category = MagicMock(id=uuid.uuid4())
        category.name = "Health"
        in_cat = _listable_habit(user_id, category_id=category.id)
        no_cat = _listable_habit(user_id)

        result, _, _ = await self._run(mock_db, user_id, [in_cat, no_cat], categories=[category])

        assert result[0].category_name == "Health"
        assert result[1].category_name is None

    async def test_streaks_come_from_the_habits_logged_and_freeze_dates(self, mock_db):
        from src.services.habits.models import HabitSchedule

        user_id = uuid.uuid4()
        habit = _listable_habit(user_id)
        habit.schedules = [HabitSchedule(start_date=date(2026, 5, 1), interval_days=1)]
        other = _listable_habit(user_id)
        other.schedules = [HabitSchedule(start_date=date(2026, 5, 1), interval_days=1)]
        logged = {habit.id: [date(2026, 5, 19), date(2026, 5, 21)]}
        frozen = {habit.id: [date(2026, 5, 20)]}

        with _freeze_now(_LATE_UTC):
            result, _, _ = await self._run(mock_db, user_id, [habit, other], logged=logged, frozen=frozen)

        assert result[0].current_streak == 2
        assert result[0].best_streak >= 2
        assert result[1].current_streak == 0

    async def test_todays_entries_are_looked_up_by_the_users_timezone_today(self, mock_db):
        user_id = uuid.uuid4()
        # 23:30 UTC on 21 May is already 22 May in Warsaw.
        with _freeze_now(_LATE_UTC):
            _, _, get_today = await self._run(mock_db, user_id, [_listable_habit(user_id)], tz="Europe/Warsaw")

        assert get_today.await_args.args[2] == date(2026, 5, 22)

    async def test_archived_filter_is_passed_through(self, mock_db):
        user_id = uuid.uuid4()

        _, list_habits, _ = await self._run(mock_db, user_id, [], archived=None)

        assert list_habits.await_args.kwargs["archived"] is None


class TestListEntriesForUser:
    async def test_reversed_range_raises_422(self, mock_db):
        with pytest.raises(HTTPException) as exc:
            await service.list_entries_for_user(mock_db, uuid.uuid4(), date(2026, 5, 10), date(2026, 5, 1))

        assert exc.value.status_code == 422

    async def test_valid_range_returns_the_repository_entries(self, mock_db):
        entries = [make_habit_entry()]
        with patch("src.services.habits.service.repository.list_entries_for_user", AsyncMock(return_value=entries)):
            result = await service.list_entries_for_user(mock_db, uuid.uuid4(), date(2026, 5, 1), date(2026, 5, 10))

        assert result == entries
