import uuid
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import DateTime, ForeignKey, Integer, String, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app import config
from app.logs import current_request_id

engine = create_async_engine(config.DATABASE_URL, pool_pre_ping=True)
session_maker = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Event(Base):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120))
    venue: Mapped[str] = mapped_column(String(120))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Seat(Base):
    __tablename__ = "seats"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("events.id"), index=True)
    label: Mapped[str] = mapped_column(String(8))
    # free, held or reserved
    status: Mapped[str] = mapped_column(String(16), default="free")


class Reservation(Base):
    __tablename__ = "reservations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    seat_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("seats.id"), index=True)
    # The gateway's user id. Reservations stores it and never looks the user up.
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    status: Mapped[Literal["held", "payment_pending", "confirmed", "failed", "expired"]] = mapped_column(
        String(16), default="held"
    )
    # Why the payment failed; set only on a failed reservation.
    failure_reason: Mapped[str | None] = mapped_column(String(200), default=None)
    hold_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def _now() -> datetime:
    return datetime.now(UTC)


class OutboxEvent(Base):
    """An event stored in the transaction of the state change it describes; the relay publishes it afterwards."""

    __tablename__ = "outbox"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    type: Mapped[str] = mapped_column(String(64))
    version: Mapped[int] = mapped_column(Integer)
    payload: Mapped[dict[str, object]] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    # The request being handled when the event was stored, taken from the context when the row is inserted.
    request_id: Mapped[str | None] = mapped_column(String(64), default=lambda: current_request_id.get())


class ProcessedMessage(Base):
    """A message already handled here: the consumer ignores it when the broker delivers it again."""

    __tablename__ = "processed_messages"

    message_id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    processed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
