from pydantic import ValidationError
from sqlalchemy import update

from app.db import Reservation, Seat, session_maker
from app.events import PaymentSucceededV1
from app.messaging import Envelope, UnknownContract, first_time

PAYMENT_EVENTS_QUEUE = "reservations.payment-events"
PAYMENT_EVENTS_KEY = "payment.succeeded"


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
    transaction as the confirmation, and the update only touches a reservation still waiting for its payment."""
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
        await session.commit()
