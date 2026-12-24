"""The events Reservations publishes and consumes. The contracts they must match are in `contracts/`."""

import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.db import OutboxEvent


class PaymentRequestedV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reservation_id: uuid.UUID
    user_id: uuid.UUID
    amount_cents: int
    currency: str
    payment_method: Literal["accepted_card"]


class PaymentSucceededV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_id: uuid.UUID
    reservation_id: uuid.UUID


def payment_requested(data: PaymentRequestedV1) -> OutboxEvent:
    return OutboxEvent(type="payment.requested", version=1, payload=data.model_dump(mode="json"))
