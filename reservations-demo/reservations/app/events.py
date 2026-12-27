"""The events Reservations publishes and consumes. The contracts they must match are in `contracts/`."""

import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.db import OutboxEvent


class PaymentRequestedV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reservation_id: uuid.UUID
    user_id: uuid.UUID
    amount_cents: int = Field(gt=0)
    currency: str = Field(min_length=3, max_length=3)
    payment_method: Literal["accepted_card", "declined_card"]


class PaymentSucceededV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_id: uuid.UUID
    reservation_id: uuid.UUID


class PaymentFailedV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_id: uuid.UUID
    reservation_id: uuid.UUID
    reason: str = Field(min_length=1)


class PaymentRefundRequestedV1(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_id: uuid.UUID
    reservation_id: uuid.UUID


def payment_refund_requested(data: PaymentRefundRequestedV1) -> OutboxEvent:
    return OutboxEvent(type="payment.refund_requested", version=1, payload=data.model_dump(mode="json"))


def payment_requested(data: PaymentRequestedV1) -> OutboxEvent:
    return OutboxEvent(type="payment.requested", version=1, payload=data.model_dump(mode="json"))
