"""Async SQLAlchemy repository for the habits service.

No business logic — pure DB query layer.
"""

from collections.abc import Sequence
from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import and_, delete, exists, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.habits.models import (
    Habit,
    HabitCategory,
    HabitEntry,
    HabitStreakFreeze,
    HabitStreakFreezeHabit,
    PresetHabit,
    UserHabitSettings,
)

# A boolean Entry with boolean_value == False is "not done". It is stored but
# is not a completion. All completion queries (streaks, stats) must use this.
COMPLETED_ENTRY = HabitEntry.boolean_value.is_distinct_from(False)


# ---------------------------------------------------------------------------
# Habit CRUD
# ---------------------------------------------------------------------------


async def get_habit_by_id(db: AsyncSession, habit_id: UUID) -> Habit | None:
    """Get a single habit by primary key."""
    result = await db.execute(select(Habit).where(Habit.id == habit_id))
    return result.scalars().first()


async def list_habits(
    db: AsyncSession,
    user_id: UUID,
    archived: bool | None = False,
) -> Sequence[Habit]:
    """List habits for a user, optionally filtering by archived status."""
    stmt = select(Habit).where(Habit.user_id == user_id)
    if archived is not None:
        stmt = stmt.where(Habit.is_archived == archived)
    stmt = stmt.order_by(Habit.sort_order, Habit.name)
    result = await db.execute(stmt)
    return result.scalars().all()


async def create_habit(db: AsyncSession, habit: Habit) -> Habit:
    """Persist a new Habit record."""
    db.add(habit)
    await db.commit()
    await db.refresh(habit)
    return habit


async def update_habit(db: AsyncSession, habit: Habit) -> Habit:
    """Commit pending changes to a Habit record."""
    await db.commit()
    await db.refresh(habit)
    return habit


async def update_habit_best_streak(db: AsyncSession, habit: Habit, best_streak: int) -> Habit:
    """Update the best_streak field on a habit."""
    habit.best_streak = best_streak
    await db.commit()
    await db.refresh(habit)
    return habit


async def delete_habit(db: AsyncSession, habit: Habit) -> None:
    """Delete a habit (cascades to entries and its place on freezes); the caller commits."""
    await db.delete(habit)
    await db.flush()


# ---------------------------------------------------------------------------
# Entry CRUD + upsert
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
    """Insert or update an entry for (habit_id, logged_at) using PostgreSQL upsert."""
    values = {
        "habit_id": habit_id,
        "user_id": user_id,
        "logged_at": logged_at,
        "boolean_value": boolean_value,
        "numeric_value": numeric_value,
        "numeric_unit": numeric_unit,
        "text_value": text_value,
    }
    stmt = (
        pg_insert(HabitEntry)
        .values(**values)
        .on_conflict_do_update(
            index_elements=["habit_id", "logged_at"],
            set_={
                "boolean_value": boolean_value,
                "numeric_value": numeric_value,
                "numeric_unit": numeric_unit,
                "text_value": text_value,
            },
        )
        .returning(HabitEntry)
    )
    result = await db.execute(stmt)
    await db.commit()
    entry = result.scalars().first()
    return entry  # type: ignore[return-value]  # INSERT ... ON CONFLICT DO UPDATE RETURNING always yields one row


async def list_entries(
    db: AsyncSession,
    habit_id: UUID,
    user_id: UUID,
    from_date: date | None = None,
    to_date: date | None = None,
) -> Sequence[HabitEntry]:
    """List entries for a habit within an optional date range."""
    stmt = select(HabitEntry).where(and_(HabitEntry.habit_id == habit_id, HabitEntry.user_id == user_id))
    if from_date is not None:
        stmt = stmt.where(HabitEntry.logged_at >= from_date)
    if to_date is not None:
        stmt = stmt.where(HabitEntry.logged_at <= to_date)
    stmt = stmt.order_by(HabitEntry.logged_at.desc())
    result = await db.execute(stmt)
    return result.scalars().all()


async def list_entries_for_user(
    db: AsyncSession, user_id: UUID, start_date: date, end_date: date
) -> Sequence[HabitEntry]:
    """List all of a user's entries across habits within an inclusive date range."""
    result = await db.execute(
        select(HabitEntry)
        .where(
            and_(
                HabitEntry.user_id == user_id,
                HabitEntry.logged_at >= start_date,
                HabitEntry.logged_at <= end_date,
            )
        )
        .order_by(HabitEntry.logged_at.desc())
    )
    return result.scalars().all()


async def get_entry_by_id(db: AsyncSession, entry_id: UUID, user_id: UUID) -> HabitEntry | None:
    """Get a single entry by primary key, scoped to user."""
    result = await db.execute(select(HabitEntry).where(and_(HabitEntry.id == entry_id, HabitEntry.user_id == user_id)))
    return result.scalars().first()


async def delete_entry(db: AsyncSession, entry: HabitEntry) -> None:
    """Delete an entry record."""
    await db.delete(entry)
    await db.commit()


async def get_logged_dates(db: AsyncSession, habit_id: UUID, user_id: UUID) -> list[date]:
    """Return logged_at dates of completed entries for a habit (for streak calculation)."""
    result = await db.execute(
        select(HabitEntry.logged_at).where(
            and_(
                HabitEntry.habit_id == habit_id,
                HabitEntry.user_id == user_id,
                COMPLETED_ENTRY,
            )
        )
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Streak freezes
# ---------------------------------------------------------------------------


def _expand(freeze: HabitStreakFreeze) -> list[date]:
    """Every day of the freeze's inclusive range."""
    return [freeze.start_date + timedelta(days=i) for i in range((freeze.end_date - freeze.start_date).days + 1)]


async def list_freezes(db: AsyncSession, user_id: UUID) -> Sequence[HabitStreakFreeze]:
    """List a user's Streak freezes, soonest start first."""
    result = await db.execute(
        select(HabitStreakFreeze)
        .where(HabitStreakFreeze.user_id == user_id)
        .order_by(HabitStreakFreeze.start_date, HabitStreakFreeze.end_date)
    )
    return result.scalars().all()


async def get_freeze_by_id(db: AsyncSession, freeze_id: UUID, user_id: UUID) -> HabitStreakFreeze | None:
    """Get a single Streak freeze, scoped to user."""
    result = await db.execute(
        select(HabitStreakFreeze).where(and_(HabitStreakFreeze.id == freeze_id, HabitStreakFreeze.user_id == user_id))
    )
    return result.scalars().first()


async def stage_freeze(db: AsyncSession, freeze: HabitStreakFreeze) -> None:
    """Add a new or changed Streak freeze to the transaction without committing it."""
    db.add(freeze)
    await db.flush()
    await db.refresh(freeze, attribute_names=["habit_links"])


async def delete_entries_in_range(
    db: AsyncSession, user_id: UUID, habit_ids: Sequence[UUID], start_date: date, end_date: date
) -> None:
    """Delete, without committing, every Entry of the habits on the inclusive day range."""
    await db.execute(
        delete(HabitEntry).where(
            and_(
                HabitEntry.user_id == user_id,
                HabitEntry.habit_id.in_(habit_ids),
                HabitEntry.logged_at >= start_date,
                HabitEntry.logged_at <= end_date,
            )
        )
    )


async def commit_freeze(db: AsyncSession, freeze: HabitStreakFreeze) -> HabitStreakFreeze:
    """Commit the transaction a staged Streak freeze belongs to."""
    await db.commit()
    await db.refresh(freeze)
    return freeze


async def delete_freezes_without_habits(db: AsyncSession, user_id: UUID) -> None:
    """Delete the user's Streak freezes that no Habit is left on, and commit the transaction."""
    await db.execute(
        delete(HabitStreakFreeze).where(
            and_(
                HabitStreakFreeze.user_id == user_id,
                ~exists().where(HabitStreakFreezeHabit.freeze_id == HabitStreakFreeze.id),
            )
        )
    )
    await db.commit()


async def delete_freeze(db: AsyncSession, freeze: HabitStreakFreeze) -> None:
    """Delete a Streak freeze; the days it covered become not logged."""
    await db.delete(freeze)
    await db.commit()


async def get_frozen_dates_for_habit(db: AsyncSession, habit_id: UUID, user_id: UUID) -> list[date]:
    """Every day frozen for a habit, expanded from the ranges of the freezes that name it."""
    result = await db.execute(
        select(HabitStreakFreeze)
        .join(HabitStreakFreezeHabit, HabitStreakFreezeHabit.freeze_id == HabitStreakFreeze.id)
        .where(and_(HabitStreakFreezeHabit.habit_id == habit_id, HabitStreakFreeze.user_id == user_id))
    )
    return sorted({d for f in result.scalars().all() for d in _expand(f)})


async def get_frozen_dates_by_habit(db: AsyncSession, user_id: UUID) -> dict[UUID, list[date]]:
    """Frozen days grouped by habit_id for a user, expanded from ranges."""
    mapping: dict[UUID, set[date]] = {}
    for freeze in await list_freezes(db, user_id):
        days = _expand(freeze)
        for habit_id in freeze.habit_ids:
            mapping.setdefault(habit_id, set()).update(days)
    return {habit_id: sorted(days) for habit_id, days in mapping.items()}


async def is_frozen(db: AsyncSession, habit_id: UUID, user_id: UUID, day: date) -> bool:
    """True when a freeze naming the habit covers the day."""
    result = await db.execute(
        select(
            exists()
            .where(HabitStreakFreezeHabit.freeze_id == HabitStreakFreeze.id)
            .where(
                and_(
                    HabitStreakFreezeHabit.habit_id == habit_id,
                    HabitStreakFreeze.user_id == user_id,
                    HabitStreakFreeze.start_date <= day,
                    HabitStreakFreeze.end_date >= day,
                )
            )
        )
    )
    return bool(result.scalar())


# ---------------------------------------------------------------------------
# Category CRUD
# ---------------------------------------------------------------------------


async def list_categories(db: AsyncSession, user_id: UUID) -> Sequence[HabitCategory]:
    """List all habit categories for a user."""
    result = await db.execute(
        select(HabitCategory)
        .where(HabitCategory.user_id == user_id)
        .order_by(HabitCategory.sort_order, HabitCategory.name)
    )
    return result.scalars().all()


async def get_category_by_id(db: AsyncSession, category_id: UUID, user_id: UUID) -> HabitCategory | None:
    """Get a single category by primary key, scoped to user."""
    result = await db.execute(
        select(HabitCategory).where(
            and_(
                HabitCategory.id == category_id,
                HabitCategory.user_id == user_id,
            )
        )
    )
    return result.scalars().first()


async def create_category(db: AsyncSession, category: HabitCategory) -> HabitCategory:
    """Persist a new category."""
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category


async def update_category(db: AsyncSession, category: HabitCategory) -> HabitCategory:
    """Commit pending changes to a category record."""
    await db.commit()
    await db.refresh(category)
    return category


async def delete_category(db: AsyncSession, category: HabitCategory) -> None:
    """Delete a category record."""
    await db.delete(category)
    await db.commit()


# ---------------------------------------------------------------------------
# User habit settings
# ---------------------------------------------------------------------------


async def get_settings(db: AsyncSession, user_id: UUID) -> UserHabitSettings | None:
    """Get user habit settings record."""
    result = await db.execute(select(UserHabitSettings).where(UserHabitSettings.user_id == user_id))
    return result.scalars().first()


async def upsert_settings(db: AsyncSession, user_id: UUID, **kwargs: Any) -> UserHabitSettings:
    """Create or update user habit settings."""
    settings = await get_settings(db, user_id)
    if settings is None:
        settings = UserHabitSettings(user_id=user_id)
        db.add(settings)

    for key, value in kwargs.items():
        setattr(settings, key, value)

    await db.commit()
    await db.refresh(settings)
    return settings


# ---------------------------------------------------------------------------
# Preset habits
# ---------------------------------------------------------------------------


async def list_presets(db: AsyncSession) -> Sequence[PresetHabit]:
    """Return all preset habit templates."""
    result = await db.execute(select(PresetHabit).order_by(PresetHabit.sort_order, PresetHabit.name))
    return result.scalars().all()


async def get_today_entries_by_habit(db: AsyncSession, user_id: UUID, today: date) -> dict[UUID, HabitEntry]:
    """Return a mapping of habit_id → today's entry for all the user's habits."""
    result = await db.execute(
        select(HabitEntry).where(and_(HabitEntry.user_id == user_id, HabitEntry.logged_at == today))
    )
    return {entry.habit_id: entry for entry in result.scalars().all()}


async def get_all_logged_dates_for_user(db: AsyncSession, user_id: UUID) -> dict[UUID, list[date]]:
    """Return completed-entry dates grouped by habit_id for a user. Single query."""
    result = await db.execute(
        select(HabitEntry.habit_id, HabitEntry.logged_at).where(and_(HabitEntry.user_id == user_id, COMPLETED_ENTRY))
    )
    mapping: dict[UUID, list[date]] = {}
    for habit_id, logged_at in result.all():
        mapping.setdefault(habit_id, []).append(logged_at)
    return mapping
