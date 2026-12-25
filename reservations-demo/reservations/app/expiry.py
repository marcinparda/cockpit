"""Expiring holds: a reservation that is not paid before `hold_expires_at` expires and its seat is free again."""

import asyncio
import logging

from sqlalchemy import func, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db import Reservation, Seat

logger = logging.getLogger(__name__)

EXPIRY_INTERVAL_SECONDS = 1


async def expire_due_holds(session_maker: async_sessionmaker[AsyncSession]) -> int:
    """Expire every hold whose time ran out and free its seat, in one transaction. Every instance runs this, and each
    hold still expires once: the conditional UPDATE locks the row, so an instance that loses the race re-reads the
    row, finds it expired and skips it. A hold waiting for its payment expires too: a payment accepted later is
    refunded (see `consumers.handle_payment_event`). Holds that ran out while the service was stopped are due at the
    first run after it starts."""
    async with session_maker() as session:
        seat_ids = (
            await session.scalars(
                update(Reservation)
                .where(Reservation.status.in_(["held", "payment_pending"]), Reservation.hold_expires_at <= func.now())
                .values(status="expired")
                .returning(Reservation.seat_id)
            )
        ).all()
        if seat_ids:
            await session.execute(update(Seat).where(Seat.id.in_(seat_ids)).values(status="free"))
        await session.commit()
        return len(seat_ids)


async def expire_holds_forever(session_maker: async_sessionmaker[AsyncSession]) -> None:
    while True:
        try:
            await expire_due_holds(session_maker)
        except Exception:
            logger.exception("Expiring holds failed, retrying")
        await asyncio.sleep(EXPIRY_INTERVAL_SECONDS)
