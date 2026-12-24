"""Payments consumes `payment.requested` and publishes `payment.succeeded`; both must match `contracts/`."""

import json
import uuid
from datetime import datetime

import pytest
from app import consumers, events, messaging
from tests.contracts import example


def test_the_payment_succeeded_event_it_publishes_matches_its_contract() -> None:
    golden = example("payment.succeeded.v1")
    data = golden["data"]
    assert isinstance(data, dict)

    row = events.payment_succeeded(
        events.PaymentSucceededV1(
            payment_id=uuid.UUID(data["payment_id"]), reservation_id=uuid.UUID(data["reservation_id"])
        )
    )
    row.id = uuid.UUID(str(golden["message_id"]))
    row.created_at = datetime.fromisoformat(str(golden["occurred_at"]))

    assert messaging.envelope(row) == golden


def test_it_understands_the_payment_requested_message_of_its_contract() -> None:
    golden = example("payment.requested.v1")

    request = consumers.parse(messaging.decode(json.dumps(golden).encode()))

    assert golden["data"] == json.loads(request.model_dump_json())


def test_it_refuses_a_version_of_payment_requested_it_has_no_contract_for() -> None:
    golden = {**example("payment.requested.v1"), "version": 2}

    with pytest.raises(messaging.UnknownContract):
        consumers.parse(messaging.decode(json.dumps(golden).encode()))
