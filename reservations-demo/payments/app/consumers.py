import logging
import uuid

from pydantic import ValidationError
from sqlalchemy import update
from sqlalchemy.dialects.postgresql import insert

from app import provider
from app.db import Payment, session_maker
from app.events import (
    PaymentFailedV1,
    PaymentRefundRequestedV1,
    PaymentRequestedV1,
    PaymentSucceededV1,
    payment_failed,
    payment_succeeded,
)
from app.messaging import Envelope, UnknownContract, first_time

logger = logging.getLogger(__name__)

PAYMENT_REQUESTS_QUEUE = "payments.payment-requests"
PAYMENT_REQUESTS_KEY = "payment.requested"
REFUND_REQUESTS_QUEUE = "payments.refund-requests"
REFUND_REQUESTS_KEY = "payment.refund_requested"
QUEUES = [PAYMENT_REQUESTS_QUEUE, REFUND_REQUESTS_QUEUE]


def parse(envelope: Envelope) -> PaymentRequestedV1:
    """The `payment.requested` contract, version 1; anything else is unknown."""
    if (envelope.type, envelope.version) != ("payment.requested", 1):
        raise UnknownContract(f"{envelope.type} v{envelope.version}")
    try:
        return PaymentRequestedV1.model_validate(envelope.data)
    except ValidationError as error:
        raise UnknownContract("payment.requested v1 does not match its contract") from error


async def handle_payment_request(envelope: Envelope) -> None:
    """Charge once and announce the result (succeeded or failed). Asked twice for one reservation (the same message
    redelivered, or a new message id), it charges once: the payment row is claimed before the provider is called, and
    a reservation can have only one payment row."""
    request = parse(envelope)
    async with session_maker() as session:
        if not await first_time(session, envelope.message_id):
            return
        # Claim the reservation first: the unique key makes a concurrent request for it wait for this transaction,
        # then find the row and do nothing, so the provider is only called by the request that holds the claim.
        payment_id = await session.scalar(
            insert(Payment)
            .values(
                id=uuid.uuid4(),
                reservation_id=request.reservation_id,
                user_id=request.user_id,
                amount_cents=request.amount_cents,
                currency=request.currency,
                method=request.payment_method,
                status="pending",
            )
            .on_conflict_do_nothing(index_elements=[Payment.reservation_id])
            .returning(Payment.id)
        )
        if payment_id is not None:
            accepted = provider.charge(request.payment_method, request.amount_cents)
            logger.info(
                "Charged the payment provider",
                extra={
                    "reservation_id": str(request.reservation_id),
                    "payment_id": str(payment_id),
                    "accepted": accepted,
                },
            )
            await session.execute(
                update(Payment).where(Payment.id == payment_id).values(status="succeeded" if accepted else "declined")
            )
            if accepted:
                session.add(
                    payment_succeeded(PaymentSucceededV1(payment_id=payment_id, reservation_id=request.reservation_id))
                )
            else:
                session.add(
                    payment_failed(
                        PaymentFailedV1(
                            payment_id=payment_id,
                            reservation_id=request.reservation_id,
                            reason=provider.DECLINED_REASON,
                        )
                    )
                )
        await session.commit()


def parse_refund(envelope: Envelope) -> PaymentRefundRequestedV1:
    """The `payment.refund_requested` contract, version 1; anything else is unknown."""
    if (envelope.type, envelope.version) != ("payment.refund_requested", 1):
        raise UnknownContract(f"{envelope.type} v{envelope.version}")
    try:
        return PaymentRefundRequestedV1.model_validate(envelope.data)
    except ValidationError as error:
        raise UnknownContract("payment.refund_requested v1 does not match its contract") from error


async def handle_refund_request(envelope: Envelope) -> None:
    """Refund a succeeded payment once. Delivered twice, it refunds once: the message is recorded in the same
    transaction, and only a payment still `succeeded` becomes `refunded`."""
    request = parse_refund(envelope)
    async with session_maker() as session:
        if not await first_time(session, envelope.message_id):
            return
        await session.execute(
            update(Payment)
            .where(Payment.id == request.payment_id, Payment.status == "succeeded")
            .values(status="refunded")
        )
        await session.commit()
