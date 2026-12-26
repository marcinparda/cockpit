"""Payments consumes `payment.requested`, publishes `payment.succeeded` and `payment.failed`; all match `contracts/`."""

import json
import uuid
from datetime import datetime

import pytest
from app import consumers, events, messaging, provider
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
    row.request_id = str(golden["request_id"])

    assert messaging.envelope(row) == golden


def test_the_payment_failed_event_it_publishes_matches_its_contract() -> None:
    golden = example("payment.failed.v1")
    data = golden["data"]
    assert isinstance(data, dict)

    row = events.payment_failed(
        events.PaymentFailedV1(
            payment_id=uuid.UUID(data["payment_id"]),
            reservation_id=uuid.UUID(data["reservation_id"]),
            reason=data["reason"],
        )
    )
    row.id = uuid.UUID(str(golden["message_id"]))
    row.created_at = datetime.fromisoformat(str(golden["occurred_at"]))
    row.request_id = str(golden["request_id"])

    assert messaging.envelope(row) == golden


def test_the_reason_it_gives_for_a_declined_card_is_the_one_of_its_contract() -> None:
    data = example("payment.failed.v1")["data"]
    assert isinstance(data, dict)

    assert provider.DECLINED_REASON == data["reason"]


def test_the_provider_declines_the_declined_card_and_accepts_the_accepted_one() -> None:
    assert provider.charge("accepted_card", 2500)
    assert not provider.charge("declined_card", 2500)


def test_it_understands_the_payment_requested_message_of_its_contract() -> None:
    golden = example("payment.requested.v1")

    request = consumers.parse(messaging.decode(json.dumps(golden).encode()))

    assert golden["data"] == json.loads(request.model_dump_json())


def test_it_refuses_a_version_of_payment_requested_it_has_no_contract_for() -> None:
    golden = {**example("payment.requested.v1"), "version": 2}

    with pytest.raises(messaging.UnknownContract):
        consumers.parse(messaging.decode(json.dumps(golden).encode()))


def test_it_understands_the_payment_refund_requested_message_of_its_contract() -> None:
    golden = example("payment.refund_requested.v1")

    request = consumers.parse_refund(messaging.decode(json.dumps(golden).encode()))

    assert golden["data"] == json.loads(request.model_dump_json())


def test_it_refuses_a_version_of_payment_refund_requested_it_has_no_contract_for() -> None:
    golden = {**example("payment.refund_requested.v1"), "version": 2}

    with pytest.raises(messaging.UnknownContract):
        consumers.parse_refund(messaging.decode(json.dumps(golden).encode()))
