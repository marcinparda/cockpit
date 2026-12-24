import uuid

from pydantic import ValidationError
from sqlalchemy.dialects.postgresql import insert

from app import provider
from app.db import Payment, session_maker
from app.events import PaymentRequestedV1, PaymentSucceededV1, payment_succeeded
from app.messaging import Envelope, UnknownContract, first_time

PAYMENT_REQUESTS_QUEUE = "payments.payment-requests"
PAYMENT_REQUESTS_KEY = "payment.requested"


def parse(envelope: Envelope) -> PaymentRequestedV1:
    """The `payment.requested` contract, version 1; anything else is unknown."""
    if (envelope.type, envelope.version) != ("payment.requested", 1):
        raise UnknownContract(f"{envelope.type} v{envelope.version}")
    try:
        return PaymentRequestedV1.model_validate(envelope.data)
    except ValidationError as error:
        raise UnknownContract("payment.requested v1 does not match its contract") from error


async def handle_payment_request(envelope: Envelope) -> None:
    """Charge once and announce it. Delivered twice, it charges once: the message is recorded in the same transaction
    as the payment and its event, and a reservation can have only one payment row."""
    request = parse(envelope)
    async with session_maker() as session:
        if not await first_time(session, envelope.message_id):
            return
        if not provider.charge(request.payment_method, request.amount_cents):
            # Declined payments are out of scope for now; the request is recorded as handled and nothing is charged.
            await session.commit()
            return
        payment_id = await session.scalar(
            insert(Payment)
            .values(
                id=uuid.uuid4(),
                reservation_id=request.reservation_id,
                user_id=request.user_id,
                amount_cents=request.amount_cents,
                currency=request.currency,
                method=request.payment_method,
                status="succeeded",
            )
            .on_conflict_do_nothing(index_elements=[Payment.reservation_id])
            .returning(Payment.id)
        )
        if payment_id is not None:
            session.add(
                payment_succeeded(PaymentSucceededV1(payment_id=payment_id, reservation_id=request.reservation_id))
            )
        await session.commit()
