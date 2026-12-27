from pydantic import ValidationError
from sqlalchemy import select, update

from app.db import Reservation, Seat, session_maker
from app.events import PaymentFailedV1, PaymentRefundRequestedV1, PaymentSucceededV1, payment_refund_requested
from app.messaging import Envelope, UnknownContract, first_time

PAYMENT_EVENTS_QUEUE = "reservations.payment-events"
PAYMENT_EVENTS_KEY = "payment.succeeded"
PAYMENT_FAILURES_QUEUE = "reservations.payment-failures"
PAYMENT_FAILURES_KEY = "payment.failed"
QUEUES = [PAYMENT_EVENTS_QUEUE, PAYMENT_FAILURES_QUEUE]


def parse(envelope: Envelope) -> PaymentSucceededV1:
    """The `payment.succeeded` contract, version 1; anything else is unknown."""
    if (envelope.type, envelope.version) != ("payment.succeeded", 1):
        raise UnknownContract(f"{envelope.type} v{envelope.version}")
    try:
        return PaymentSucceededV1.model_validate(envelope.data)
    except ValidationError as error:
        raise UnknownContract("payment.succeeded v1 does not match its contract") from error


async def handle_payment_event(envelope: Envelope) -> None:
    """Confirm the reservation and its seat. Delivered twice, it confirms once: the message is recorded in the same
    transaction as the confirmation, and the update only touches a reservation still waiting for its payment. A
    payment that arrives after the hold expired confirms nothing and is refunded: the refund request is stored in the
    same transaction, so a payment is either confirmed or refunded, never both (the two updates lock the same row)."""
    event = parse(envelope)
    async with session_maker() as session:
        if not await first_time(session, envelope.message_id):
            return
        seat_id = await session.scalar(
            update(Reservation)
            .where(Reservation.id == event.reservation_id, Reservation.status == "payment_pending")
            .values(status="confirmed")
            .returning(Reservation.seat_id)
        )
        if seat_id is not None:
            await session.execute(update(Seat).where(Seat.id == seat_id).values(status="reserved"))
        elif (
            await session.scalar(select(Reservation.status).where(Reservation.id == event.reservation_id)) == "expired"
        ):
            session.add(
                payment_refund_requested(
                    PaymentRefundRequestedV1(payment_id=event.payment_id, reservation_id=event.reservation_id)
                )
            )
        await session.commit()


def parse_failure(envelope: Envelope) -> PaymentFailedV1:
    """The `payment.failed` contract, version 1; anything else is unknown."""
    if (envelope.type, envelope.version) != ("payment.failed", 1):
        raise UnknownContract(f"{envelope.type} v{envelope.version}")
    try:
        return PaymentFailedV1.model_validate(envelope.data)
    except ValidationError as error:
        raise UnknownContract("payment.failed v1 does not match its contract") from error


async def handle_payment_failure(envelope: Envelope) -> None:
    """Mark the reservation failed with the reason and free its seat. Delivered twice, it changes nothing the second
    time: the message is recorded in the same transaction, and only a reservation still waiting for its payment fails,
    so a seat another user holds by then is never touched."""
    event = parse_failure(envelope)
    async with session_maker() as session:
        if not await first_time(session, envelope.message_id):
            return
        seat_id = await session.scalar(
            update(Reservation)
            .where(Reservation.id == event.reservation_id, Reservation.status == "payment_pending")
            .values(status="failed", failure_reason=event.reason)
            .returning(Reservation.seat_id)
        )
        if seat_id is not None:
            await session.execute(update(Seat).where(Seat.id == seat_id).values(status="free"))
        await session.commit()
