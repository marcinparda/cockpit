import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app import config, consumers, events, expiry, messaging
from app.db import Base, Event, Reservation, Seat, engine, session_maker
from app.logs import RequestContextMiddleware, configure_logging
from app.seed import seed

# Any constant all instances agree on: the Postgres advisory lock that serialises table creation and seeding.
STARTUP_LOCK_ID = 4260


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # Several instances start at once: one at a time creates the tables and seeds.
    async with engine.connect() as lock:
        await lock.execute(text("SELECT pg_advisory_lock(:id)"), {"id": STARTUP_LOCK_ID})
        try:
            async with engine.begin() as connection:
                await connection.run_sync(Base.metadata.create_all)
            async with session_maker() as session:
                await seed(session)
        finally:
            await lock.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": STARTUP_LOCK_ID})
    broker = await messaging.connect(config.BROKER_URL)
    await messaging.start_consumer(
        broker, consumers.PAYMENT_EVENTS_QUEUE, consumers.PAYMENT_EVENTS_KEY, consumers.handle_payment_event
    )
    await messaging.start_consumer(
        broker, consumers.PAYMENT_FAILURES_QUEUE, consumers.PAYMENT_FAILURES_KEY, consumers.handle_payment_failure
    )
    relay = asyncio.create_task(messaging.relay_outbox(broker, session_maker))
    expiring = asyncio.create_task(expiry.expire_holds_forever(session_maker))
    yield
    relay.cancel()
    expiring.cancel()
    await broker.close()
    await engine.dispose()


configure_logging("reservations")
app = FastAPI(title="Reservations", lifespan=lifespan)
app.add_middleware(RequestContextMiddleware)


async def db_session() -> AsyncIterator[AsyncSession]:
    async with session_maker() as session:
        yield session


Db = Annotated[AsyncSession, Depends(db_session)]


class EventOut(BaseModel):
    id: uuid.UUID
    name: str
    venue: str
    starts_at: datetime
    free_seats: int


class SeatOut(BaseModel):
    id: uuid.UUID
    label: str
    status: Literal["free", "held", "reserved"]


@app.get("/health")
async def health(db: Db) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/v1/events")
async def list_events(db: Db) -> list[EventOut]:
    free = func.count(Seat.id).filter(Seat.status == "free")
    rows = await db.execute(
        select(Event, free).outerjoin(Seat, Seat.event_id == Event.id).group_by(Event.id).order_by(Event.starts_at)
    )
    return [
        EventOut(id=e.id, name=e.name, venue=e.venue, starts_at=e.starts_at, free_seats=free_seats)
        for e, free_seats in rows
    ]


@app.get("/api/v1/events/{event_id}/seats")
async def list_seats(event_id: uuid.UUID, db: Db) -> list[SeatOut]:
    if await db.get(Event, event_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    rows = await db.scalars(select(Seat).where(Seat.event_id == event_id).order_by(Seat.label))
    return [SeatOut.model_validate(s, from_attributes=True) for s in rows]


class HoldCreate(BaseModel):
    seat_id: uuid.UUID
    user_id: uuid.UUID


class ReservationOut(BaseModel):
    id: uuid.UUID
    event_id: uuid.UUID
    event_name: str
    seat_id: uuid.UUID
    seat_label: str
    status: Literal["held", "payment_pending", "confirmed", "failed", "expired"]
    failure_reason: str | None
    hold_expires_at: datetime
    seconds_left: int


def _reservation_out(reservation: Reservation, seat: Seat, event: Event) -> ReservationOut:
    left = (reservation.hold_expires_at - datetime.now(UTC)).total_seconds()
    return ReservationOut(
        id=reservation.id,
        event_id=event.id,
        event_name=event.name,
        seat_id=seat.id,
        seat_label=seat.label,
        status=reservation.status,
        failure_reason=reservation.failure_reason,
        hold_expires_at=reservation.hold_expires_at,
        seconds_left=max(0, int(left)),
    )


@app.post("/api/v1/reservations", status_code=status.HTTP_201_CREATED)
async def hold_seat(body: HoldCreate, db: Db) -> ReservationOut:
    """Hold a free seat. The conditional UPDATE locks the seat row in Postgres, so of many simultaneous
    requests (on any instance) exactly one flips free to held; the rest match no row and get 409."""
    taken = await db.scalar(
        update(Seat).where(Seat.id == body.seat_id, Seat.status == "free").values(status="held").returning(Seat.id)
    )
    if taken is None:
        if await db.get(Seat, body.seat_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Seat not found")
        raise HTTPException(status.HTTP_409_CONFLICT, "Seat is already taken")
    reservation = Reservation(
        seat_id=body.seat_id,
        user_id=body.user_id,
        hold_expires_at=datetime.now(UTC) + timedelta(seconds=config.HOLD_SECONDS),
    )
    db.add(reservation)
    await db.commit()
    row = (
        await db.execute(
            select(Seat, Event).join(Event, Event.id == Seat.event_id).where(Seat.id == reservation.seat_id)
        )
    ).one()
    return _reservation_out(reservation, row.Seat, row.Event)


@app.get("/api/v1/reservations")
async def list_reservations(user_id: uuid.UUID, db: Db) -> list[ReservationOut]:
    rows = await db.execute(
        select(Reservation, Seat, Event)
        .join(Seat, Seat.id == Reservation.seat_id)
        .join(Event, Event.id == Seat.event_id)
        .where(Reservation.user_id == user_id)
        .order_by(Reservation.hold_expires_at)
    )
    return [_reservation_out(r, s, e) for r, s, e in rows]


class PaymentCreate(BaseModel):
    user_id: uuid.UUID
    payment_method: Literal["accepted_card", "declined_card"]


@app.post("/api/v1/reservations/{reservation_id}/payment", status_code=status.HTTP_202_ACCEPTED)
async def pay_for_reservation(reservation_id: uuid.UUID, body: PaymentCreate, db: Db) -> ReservationOut:
    """Ask Payments to charge for a hold. The state change and the `payment.requested` event are stored in one
    transaction; the relay publishes the event, and the reservation is confirmed when Payments answers. Asking again
    for a reservation already waiting for its payment, or confirmed, changes nothing and charges nothing more."""
    row = (
        await db.execute(
            select(Reservation, Seat, Event)
            .join(Seat, Seat.id == Reservation.seat_id)
            .join(Event, Event.id == Seat.event_id)
            .where(Reservation.id == reservation_id, Reservation.user_id == body.user_id)
            .with_for_update(of=Reservation)
        )
    ).one_or_none()
    # Another user's hold looks the same as one that doesn't exist.
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reservation not found")
    reservation = row.Reservation
    if reservation.status == "expired":
        raise HTTPException(status.HTTP_409_CONFLICT, "The hold has expired")
    if reservation.status == "held":
        if reservation.hold_expires_at <= datetime.now(UTC):
            raise HTTPException(status.HTTP_409_CONFLICT, "The hold has expired")
        reservation.status = "payment_pending"
        db.add(
            events.payment_requested(
                events.PaymentRequestedV1(
                    reservation_id=reservation.id,
                    user_id=reservation.user_id,
                    amount_cents=config.SEAT_PRICE_CENTS,
                    currency=config.CURRENCY,
                    payment_method=body.payment_method,
                )
            )
        )
        await db.commit()
    return _reservation_out(reservation, row.Seat, row.Event)
