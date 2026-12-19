"""Business logic for the habits service."""

from collections.abc import Sequence
from datetime import date, datetime
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.habits import report_service, repository, streak_service
from src.services.habits.models import (
    Habit,
    HabitCategory,
    HabitEntry,
    HabitSchedule,
    HabitStreakFreeze,
    HabitStreakFreezeHabit,
    PresetHabit,
    UserHabitSettings,
)
from src.services.habits.schemas import (
    HabitCategoryCreate,
    HabitCreate,
    HabitEntryResponse,
    HabitReportResponse,
    HabitResponse,
    HabitStreakFreezeCreate,
    HabitUpdate,
    StreakResponse,
    UserHabitSettingsUpdate,
)

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

_FORBIDDEN_FIELDS: dict[str, list[str]] = {
    "boolean": ["numeric_value", "text_value"],
    "numeric": ["text_value"],
    "text": ["numeric_value"],
}


def _validate_entry_type(
    habit_type: str,
    boolean_value: bool | None,
    numeric_value: float | None,
    text_value: str | None,
) -> None:
    """Raise HTTP 422 if the entry values are incompatible with the habit type."""
    forbidden = _FORBIDDEN_FIELDS.get(habit_type, [])
    values = {"numeric_value": numeric_value, "text_value": text_value}
    for field in forbidden:
        if values.get(field) is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Field '{field}' is not allowed for habit type '{habit_type}'",
            )
    if habit_type == "boolean" and numeric_value is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Field 'numeric_value' is not allowed for habit type 'boolean'",
        )


async def _get_habit_or_404(db: AsyncSession, habit_id: UUID, user_id: UUID) -> Habit:
    habit = await repository.get_habit_by_id(db, habit_id)
    if not habit or habit.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Habit not found",
        )
    return habit


# ---------------------------------------------------------------------------
# Habit CRUD
# ---------------------------------------------------------------------------


async def list_habits(
    db: AsyncSession,
    user_id: UUID,
    archived: bool | None = False,
) -> Sequence[Habit]:
    return await repository.list_habits(db, user_id, archived=archived)


async def list_habits_with_status(
    db: AsyncSession,
    user_id: UUID,
    archived: bool | None = False,
) -> list[HabitResponse]:
    """The User's Habits with today's Entry, category name and current/best Streak."""
    habits = await list_habits(db, user_id, archived=archived)
    user_today = await today_for_user(db, user_id)
    today_entries = await repository.get_today_entries_by_habit(db, user_id, user_today)
    category_names = {c.id: c.name for c in await repository.list_categories(db, user_id)}
    all_logged = await repository.get_all_logged_dates_for_user(db, user_id)
    all_freezes = await repository.get_frozen_dates_by_habit(db, user_id)
    result: list[HabitResponse] = []
    for h in habits:
        r = HabitResponse.model_validate(h)
        entry = today_entries.get(h.id)
        if entry:
            r.today_entry = HabitEntryResponse.model_validate(entry)
        if h.category_id:
            r.category_name = category_names.get(h.category_id)
        streak = streak_service.calculate_streak(
            h, all_logged.get(h.id, []), all_freezes.get(h.id, []), today=user_today
        )
        r.current_streak = streak.current_streak
        r.best_streak = streak.best_streak
        result.append(r)
    return result


async def today_for_user(db: AsyncSession, user_id: UUID) -> date:
    """Today as a date in the User's Settings timezone (UTC when none is set)."""
    user_settings = await repository.get_settings(db, user_id)
    name = user_settings.timezone if user_settings else None
    try:
        tz = ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        tz = ZoneInfo("UTC")
    return datetime.now(tz).date()


async def get_habit(db: AsyncSession, habit_id: UUID, user_id: UUID) -> Habit:
    return await _get_habit_or_404(db, habit_id, user_id)


async def create_habit(db: AsyncSession, user_id: UUID, data: HabitCreate) -> Habit:
    habit = Habit(
        user_id=user_id,
        name=data.name,
        icon=data.icon,
        type=data.type,
        color=data.color,
        target_value=data.target_value,
        target_unit=data.target_unit,
        streak_mode=data.streak_mode,
        category_id=data.category_id,
        sort_order=data.sort_order,
    )
    # The first Schedule starts on the Habit's creation day.
    habit.schedules.append(
        HabitSchedule(start_date=await today_for_user(db, user_id), interval_days=data.schedule_interval_days)
    )
    return await repository.create_habit(db, habit)


async def _change_schedule(db: AsyncSession, habit: Habit, user_id: UUID, interval_days: int) -> None:
    """Start a new Schedule today; earlier Periods keep the old one.

    A change on the day the latest Schedule started (several changes on one day,
    or a change on the creation day) replaces that Schedule instead.
    """
    latest = habit.schedules[-1] if habit.schedules else None
    if latest is not None and latest.interval_days == interval_days:
        return
    today = await today_for_user(db, user_id)
    if latest is not None and latest.start_date >= today:
        previous = habit.schedules[-2] if len(habit.schedules) > 1 else None
        if previous is not None and previous.interval_days == interval_days:
            habit.schedules.remove(latest)  # changed back on the same day: no change at all
        else:
            latest.interval_days = interval_days
    else:
        habit.schedules.append(HabitSchedule(start_date=today, interval_days=interval_days))


async def update_habit(db: AsyncSession, habit_id: UUID, user_id: UUID, data: HabitUpdate) -> Habit:
    habit = await _get_habit_or_404(db, habit_id, user_id)
    update_data = data.model_dump(exclude_unset=True)
    new_interval = update_data.pop("schedule_interval_days", None)
    if update_data.get("is_archived") is True and not habit.is_archived:
        habit.archived_at = await today_for_user(db, user_id)
    elif update_data.get("is_archived") is False:
        habit.archived_at = None
    if new_interval is not None:
        await _change_schedule(db, habit, user_id, new_interval)
    for field, value in update_data.items():
        setattr(habit, field, value)
    return await repository.update_habit(db, habit)


async def delete_habit(db: AsyncSession, habit_id: UUID, user_id: UUID) -> None:
    habit = await _get_habit_or_404(db, habit_id, user_id)
    await repository.delete_habit(db, habit)
    # Deleting a Habit removes it from its freezes; a freeze left with no Habit goes too.
    await repository.delete_freezes_without_habits(db, user_id)


# ---------------------------------------------------------------------------
# Entry upsert / delete
# ---------------------------------------------------------------------------


async def upsert_entry(
    db: AsyncSession,
    habit_id: UUID,
    user_id: UUID,
    logged_at: date,
    boolean_value: bool | None = None,
    numeric_value: float | None = None,
    numeric_unit: str | None = None,
    text_value: str | None = None,
) -> HabitEntry:
    habit = await _get_habit_or_404(db, habit_id, user_id)

    _validate_entry_type(habit.type, boolean_value, numeric_value, text_value)

    if await repository.is_frozen(db, habit_id, user_id, logged_at):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{logged_at} is frozen for this habit by a Streak freeze; it cannot hold an Entry",
        )

    entry = await repository.upsert_entry(
        db,
        habit_id=habit_id,
        user_id=user_id,
        logged_at=logged_at,
        boolean_value=boolean_value,
        numeric_value=numeric_value,
        numeric_unit=numeric_unit,
        text_value=text_value,
    )

    # Recalculate streak and update best_streak if necessary
    logged_dates = await repository.get_logged_dates(db, habit_id, user_id)
    frozen_dates = await repository.get_frozen_dates_for_habit(db, habit_id, user_id)
    streak_result = streak_service.calculate_streak(
        habit, logged_dates, frozen_dates, today=await today_for_user(db, user_id)
    )

    if streak_result.best_streak > habit.best_streak:
        await repository.update_habit_best_streak(db, habit, streak_result.best_streak)

    return entry


async def list_entries(
    db: AsyncSession,
    habit_id: UUID,
    user_id: UUID,
    from_date: date | None = None,
    to_date: date | None = None,
) -> Sequence[HabitEntry]:
    await _get_habit_or_404(db, habit_id, user_id)
    return await repository.list_entries(db, habit_id, user_id, from_date, to_date)


async def list_entries_for_user(
    db: AsyncSession, user_id: UUID, start_date: date, end_date: date
) -> Sequence[HabitEntry]:
    """All of the User's Entries across Habits within start_date..end_date (inclusive)."""
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="end_date must not be before start_date",
        )
    return await repository.list_entries_for_user(db, user_id, start_date, end_date)


async def delete_entry(db: AsyncSession, habit_id: UUID, entry_id: UUID, user_id: UUID) -> None:
    await _get_habit_or_404(db, habit_id, user_id)
    entry = await repository.get_entry_by_id(db, entry_id, user_id)
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Entry not found",
        )
    await repository.delete_entry(db, entry)


# ---------------------------------------------------------------------------
# Streak
# ---------------------------------------------------------------------------


async def get_streak(db: AsyncSession, habit_id: UUID, user_id: UUID) -> StreakResponse:
    habit = await _get_habit_or_404(db, habit_id, user_id)
    logged_dates = await repository.get_logged_dates(db, habit_id, user_id)
    frozen_dates = await repository.get_frozen_dates_for_habit(db, habit_id, user_id)
    result = streak_service.calculate_streak(habit, logged_dates, frozen_dates, today=await today_for_user(db, user_id))
    return StreakResponse(
        current_streak=result.current_streak,
        best_streak=result.best_streak,
        last_period_completed=result.last_period_completed,
    )


# ---------------------------------------------------------------------------
# Streak freeze
# ---------------------------------------------------------------------------


async def list_freezes(db: AsyncSession, user_id: UUID) -> Sequence[HabitStreakFreeze]:
    return await repository.list_freezes(db, user_id)


async def _get_freeze_or_404(db: AsyncSession, freeze_id: UUID, user_id: UUID) -> HabitStreakFreeze:
    freeze = await repository.get_freeze_by_id(db, freeze_id, user_id)
    if freeze is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Streak freeze not found")
    return freeze


async def _check_habits(db: AsyncSession, habit_ids: list[UUID], user_id: UUID, already_named: set[UUID]) -> None:
    """Every Habit must be the User's; only active ones can be newly added to a freeze."""
    for habit_id in habit_ids:
        habit = await _get_habit_or_404(db, habit_id, user_id)
        if habit.is_archived and habit_id not in already_named:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Habit '{habit.name}' is archived and cannot be added to a Streak freeze",
            )


def _clean_reason(reason: str | None) -> str | None:
    """The trimmed reason; a blank one is None."""
    return (reason or "").strip() or None


async def _save_freeze(db: AsyncSession, freeze: HabitStreakFreeze, data: HabitStreakFreezeCreate) -> HabitStreakFreeze:
    """Apply the data to the freeze and save it; a frozen day has no Entries, so the covered ones are deleted."""
    habit_ids = list(dict.fromkeys(data.habit_ids))
    freeze.start_date = data.start_date
    freeze.end_date = data.end_date
    freeze.reason = _clean_reason(data.reason)
    kept = [link for link in freeze.habit_links if link.habit_id in habit_ids]
    named = {link.habit_id for link in kept}
    freeze.habit_links = kept + [HabitStreakFreezeHabit(habit_id=h) for h in habit_ids if h not in named]
    await repository.stage_freeze(db, freeze)
    await repository.delete_entries_in_range(db, freeze.user_id, habit_ids, data.start_date, data.end_date)
    return await repository.commit_freeze(db, freeze)


async def create_freeze(db: AsyncSession, user_id: UUID, data: HabitStreakFreezeCreate) -> HabitStreakFreeze:
    """Create a Streak freeze and delete the Entries of its Habits on its days."""
    await _check_habits(db, list(dict.fromkeys(data.habit_ids)), user_id, set())
    freeze = HabitStreakFreeze(user_id=user_id, start_date=data.start_date, end_date=data.end_date)
    return await _save_freeze(db, freeze, data)


async def update_freeze(
    db: AsyncSession, freeze_id: UUID, user_id: UUID, data: HabitStreakFreezeCreate
) -> HabitStreakFreeze:
    """Change a Streak freeze's dates, Habits and reason; newly covered Entries are deleted."""
    freeze = await _get_freeze_or_404(db, freeze_id, user_id)
    await _check_habits(db, list(dict.fromkeys(data.habit_ids)), user_id, set(freeze.habit_ids))
    return await _save_freeze(db, freeze, data)


async def delete_freeze(db: AsyncSession, freeze_id: UUID, user_id: UUID) -> None:
    freeze = await _get_freeze_or_404(db, freeze_id, user_id)
    await repository.delete_freeze(db, freeze)


# ---------------------------------------------------------------------------
# Category CRUD
# ---------------------------------------------------------------------------


async def list_categories(db: AsyncSession, user_id: UUID) -> Sequence[HabitCategory]:
    return await repository.list_categories(db, user_id)


async def create_category(db: AsyncSession, user_id: UUID, data: HabitCategoryCreate) -> HabitCategory:
    category = HabitCategory(
        user_id=user_id,
        name=data.name,
        color=data.color,
        sort_order=data.sort_order,
    )
    return await repository.create_category(db, category)


async def update_category(
    db: AsyncSession, category_id: UUID, user_id: UUID, data: HabitCategoryCreate
) -> HabitCategory:
    category = await repository.get_category_by_id(db, category_id, user_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )
    category.name = data.name
    if data.color is not None:
        category.color = data.color
    category.sort_order = data.sort_order
    return await repository.update_category(db, category)


async def delete_category(db: AsyncSession, category_id: UUID, user_id: UUID) -> None:
    category = await repository.get_category_by_id(db, category_id, user_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )
    await repository.delete_category(db, category)


# ---------------------------------------------------------------------------
# Habit report
# ---------------------------------------------------------------------------


async def get_report(db: AsyncSession, user_id: UUID, start: date, end: date) -> HabitReportResponse:
    """The Habit report of a Report period; it may not end after today or start after it ends."""
    if end < start:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="to must not be before from")
    if end > await today_for_user(db, user_id):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="to must not be after today")
    habits = await repository.list_habits(db, user_id, archived=None)
    logged = await repository.get_all_logged_dates_for_user(db, user_id)
    freezes = await repository.get_frozen_dates_by_habit(db, user_id)
    entries = await repository.list_entries_for_user(db, user_id, start, end)
    return report_service.build_report(habits, logged, freezes, entries, start, end)


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------


async def get_settings(db: AsyncSession, user_id: UUID) -> UserHabitSettings:
    settings = await repository.get_settings(db, user_id)
    if settings is None:
        settings = await repository.upsert_settings(db, user_id)
    return settings


async def update_settings(db: AsyncSession, user_id: UUID, data: UserHabitSettingsUpdate) -> UserHabitSettings:
    update_kwargs = data.model_dump(exclude_unset=True)
    return await repository.upsert_settings(db, user_id, **update_kwargs)


# ---------------------------------------------------------------------------
# Presets
# ---------------------------------------------------------------------------


async def list_presets(db: AsyncSession) -> Sequence[PresetHabit]:
    return await repository.list_presets(db)
