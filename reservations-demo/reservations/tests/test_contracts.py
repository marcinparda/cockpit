"""Reservations publishes `payment.requested`, consumes `payment.succeeded` and `payment.failed`, per `contracts/`."""

import json
import uuid
from datetime import datetime

import pytest
from app import consumers, events, messaging
from tests.contracts import example


def test_the_payment_requested_event_it_publishes_matches_its_contract() -> None:
    golden = example("payment.requested.v1")
    data = golden["data"]
    assert isinstance(data, dict)

    row = events.payment_requested(
        events.PaymentRequestedV1(
            reservation_id=uuid.UUID(data["reservation_id"]),
            user_id=uuid.UUID(data["user_id"]),
            amount_cents=data["amount_cents"],
            currency=data["currency"],
            payment_method=data["payment_method"],
        )
    )
    row.id = uuid.UUID(str(golden["message_id"]))
    row.created_at = datetime.fromisoformat(str(golden["occurred_at"]))
    row.request_id = str(golden["request_id"])

    assert messaging.envelope(row) == golden


def test_it_understands_the_payment_succeeded_message_of_its_contract() -> None:
    golden = example("payment.succeeded.v1")

    event = consumers.parse(messaging.decode(json.dumps(golden).encode()))

    assert golden["data"] == {"payment_id": str(event.payment_id), "reservation_id": str(event.reservation_id)}


def test_it_refuses_a_version_of_payment_succeeded_it_has_no_contract_for() -> None:
    golden = {**example("payment.succeeded.v1"), "version": 2}

    with pytest.raises(messaging.UnknownContract):
        consumers.parse(messaging.decode(json.dumps(golden).encode()))


def test_it_understands_the_payment_failed_message_of_its_contract() -> None:
    golden = example("payment.failed.v1")

    event = consumers.parse_failure(messaging.decode(json.dumps(golden).encode()))

    assert golden["data"] == {
        "payment_id": str(event.payment_id),
        "reservation_id": str(event.reservation_id),
        "reason": event.reason,
    }


def test_it_refuses_a_version_of_payment_failed_it_has_no_contract_for() -> None:
    golden = {**example("payment.failed.v1"), "version": 2}

    with pytest.raises(messaging.UnknownContract):
        consumers.parse_failure(messaging.decode(json.dumps(golden).encode()))


def test_the_refund_request_event_it_publishes_matches_its_contract() -> None:
    golden = example("payment.refund_requested.v1")
    data = golden["data"]
    assert isinstance(data, dict)

    row = events.payment_refund_requested(
        events.PaymentRefundRequestedV1(
            payment_id=uuid.UUID(data["payment_id"]), reservation_id=uuid.UUID(data["reservation_id"])
        )
    )
    row.id = uuid.UUID(str(golden["message_id"]))
    row.created_at = datetime.fromisoformat(str(golden["occurred_at"]))
    row.request_id = str(golden["request_id"])

    assert messaging.envelope(row) == golden
