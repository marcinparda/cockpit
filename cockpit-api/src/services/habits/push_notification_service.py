"""Daily habit reminder via Web Push.

Each user may configure one daily reminder (time of day + IANA timezone) in
their habit settings. A scheduler job calls ``send_due_push_notifications``
every minute; a user is notified at most once per local day, and only when a
non-archived Habit's current Period is still not completed.
"""

import asyncio
import json
import logging
from datetime import UTC, date, datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pywebpush import WebPushException, webpush
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.services.habits.models import Habit, HabitEntry, HabitStreakFreeze, HabitStreakFreezeHabit, UserHabitSettings
from src.services.habits.repository import COMPLETED_ENTRY
from src.services.habits.streak_service import current_period

logger = logging.getLogger(__name__)

# The scheduler ticks every minute; tolerate a late tick up to this long.
SEND_WINDOW = timedelta(minutes=5)
GONE_STATUS_CODES = {404, 410}
PAYLOAD = {"title": "Habit reminder", "body": "Time to log your habits"}


def _resolve_tz(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        logger.warning("Invalid timezone %r — falling back to UTC", name)
        return ZoneInfo("UTC")


def _is_reminder_time(local_now: datetime, user_settings: UserHabitSettings) -> bool:
    """True when local_now is within SEND_WINDOW after the configured time."""
    assert user_settings.reminder_time is not None  # the caller's query filters reminder_time IS NOT NULL
    target = datetime.combine(local_now.date(), user_settings.reminder_time, tzinfo=local_now.tzinfo)
    return timedelta(0) <= local_now - target < SEND_WINDOW


async def _has_incomplete_current_period(db: AsyncSession, user_id: UUID, today: date) -> bool | None:
    """True if some non-archived Habit's current Period is not completed; None if no Habit exists.

    A Period is completed by one done Entry on any of its days. A Habit frozen today is not due.
    """
    habits = (
        (await db.execute(select(Habit).where(and_(Habit.user_id == user_id, Habit.is_archived == False))))
        .scalars()
        .all()
    )
    if not habits:
        return None
    periods = {h.id: current_period(h.schedules, today) for h in habits}
    # A Habit with no current Period (its Schedule starts after today) is not due.
    due = {hid: p for hid, p in periods.items() if p is not None}
    if not due:
        return False
    rows = (
        await db.execute(
            select(HabitEntry.habit_id, HabitEntry.logged_at).where(
                and_(
                    HabitEntry.user_id == user_id,
                    HabitEntry.habit_id.in_(due),
                    HabitEntry.logged_at >= min(p.start for p in due.values()),
                    HabitEntry.logged_at <= today,
                    COMPLETED_ENTRY,
                )
            )
        )
    ).all()
    done = {(habit_id, logged_at) for habit_id, logged_at in rows}
    incomplete = [
        habit_id for habit_id, period in due.items() if not any((habit_id, day) in done for day in period.days())
    ]
    if not incomplete:
        return False
    frozen_today = set(
        (
            await db.execute(
                select(HabitStreakFreezeHabit.habit_id)
                .join(HabitStreakFreeze, HabitStreakFreeze.id == HabitStreakFreezeHabit.freeze_id)
                .where(
                    and_(
                        HabitStreakFreeze.user_id == user_id,
                        HabitStreakFreezeHabit.habit_id.in_(incomplete),
                        HabitStreakFreeze.start_date <= today,
                        HabitStreakFreeze.end_date >= today,
                    )
                )
            )
        )
        .scalars()
        .all()
    )
    return any(habit_id not in frozen_today for habit_id in incomplete)


async def _send(db: AsyncSession, user_settings: UserHabitSettings, local_date: date) -> None:
    user_id = user_settings.user_id
    try:
        # webpush is synchronous (requests) — keep it off the event loop.
        await asyncio.to_thread(
            webpush,
            subscription_info=user_settings.push_subscription,
            data=json.dumps(PAYLOAD),
            vapid_private_key=settings.VAPID_PRIVATE_KEY,
            vapid_claims={"sub": settings.VAPID_CONTACT},
        )
    except WebPushException as exc:
        status = getattr(exc.response, "status_code", None)
        body = getattr(exc.response, "text", None)
        if status in GONE_STATUS_CODES:
            logger.warning("Push subscription gone (HTTP %s) for user %s — clearing", status, user_id)
            user_settings.push_subscription = None
            user_settings.notifications_enabled = False
            await db.commit()
        else:
            logger.error(
                "Push failed for user %s: status=%s body=%s error=%s",
                user_id,
                status,
                body,
                exc,
            )
        return
    except Exception:
        logger.exception("Push failed for user %s", user_id)
        return

    user_settings.last_reminder_sent_on = local_date
    await db.commit()
    logger.info("Daily habit reminder sent to user %s", user_id)


async def send_due_push_notifications(db: AsyncSession, now: datetime | None = None) -> None:
    """Send the daily reminder to every user whose reminder time has come."""
    if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
        logger.debug("VAPID keys not configured — skipping reminders")
        return

    now_utc = now or datetime.now(tz=UTC)
    rows = (
        (await db.execute(select(UserHabitSettings).where(UserHabitSettings.reminder_time.isnot(None)))).scalars().all()
    )
    logger.debug("Reminder check: %d user(s) with a reminder configured", len(rows))

    for user_settings in rows:
        user_id = user_settings.user_id
        try:
            local_now = now_utc.astimezone(_resolve_tz(user_settings.timezone))
            local_date = local_now.date()

            if not user_settings.notifications_enabled:
                logger.debug("Reminder skipped for user %s: notifications disabled", user_id)
            elif not user_settings.push_subscription:
                logger.debug("Reminder skipped for user %s: no subscription", user_id)
            elif not _is_reminder_time(local_now, user_settings):
                logger.debug("Reminder skipped for user %s: not due yet", user_id)
            elif user_settings.last_reminder_sent_on == local_date:
                logger.debug("Reminder skipped for user %s: already sent today", user_id)
            else:
                incomplete = await _has_incomplete_current_period(db, user_id, local_date)
                if incomplete is None:
                    logger.info("Reminder skipped for user %s: no due habits", user_id)
                elif not incomplete:
                    logger.info("Reminder skipped for user %s: every current Period completed", user_id)
                else:
                    await _send(db, user_settings, local_date)
        except Exception:
            logger.exception("Reminder failed for user %s", user_id)
