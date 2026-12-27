"""Holds that are not paid in time expire, through the gateway's HTTP API against the running stack."""

import time
from collections.abc import Iterator

import httpx
import pytest

from tests import stack
from tests.test_holds_api import _log_in_as_new_user
from tests.test_payments_api import PAY, _hold, _seat_status, _status


@pytest.fixture
def services_restored() -> Iterator[None]:
    """A test may stop a service; whatever happens, the next test finds it running."""
    yield
    stack.compose("up", "--wait", "--detach", "reservations", "payments")


def _expire_at(reservation_id: str, offset: str) -> None:
    """Move the hold's end to `now() + offset` (SQL interval syntax), as a different HOLD_SECONDS would have."""
    stack.sql(
        "reservations-db",
        f"UPDATE reservations SET hold_expires_at = now() + interval '{offset}' WHERE id = '{reservation_id}'",
    )


def _lapse(reservation_id: str) -> None:
    _expire_at(reservation_id, "-1 minute")


def _wait_expired(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> None:
    stack.wait_until(lambda: _status(client, auth, reservation_id) == "expired", "the hold to expire")


def test_an_unpaid_hold_expires_and_another_user_can_hold_the_seat(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    _expire_at(hold["id"], "2 seconds")
    other = _log_in_as_new_user(client)
    assert client.post("/api/v1/reservations", json={"seat_id": hold["seat_id"]}, headers=other).status_code == 409

    _wait_expired(client, auth, hold["id"])

    assert _seat_status(client, auth, hold) == "free"
    assert client.post("/api/v1/reservations", json={"seat_id": hold["seat_id"]}, headers=other).status_code == 201


def test_an_expired_hold_cannot_be_paid(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    _lapse(hold["id"])
    _wait_expired(client, auth, hold["id"])

    response = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)

    assert response.status_code == 409
    assert client.get("/api/v1/payments", headers=auth).json() == []


def test_a_hold_expires_once_even_with_two_instances_running(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    _lapse(hold["id"])
    _wait_expired(client, auth, hold["id"])
    other = _log_in_as_new_user(client)
    assert client.post("/api/v1/reservations", json={"seat_id": hold["seat_id"]}, headers=other).status_code == 201

    time.sleep(3)  # several more rounds of both instances

    # An expiry that ran twice would free the seat the other user holds now.
    assert _seat_status(client, auth, hold) == "held"


def test_holds_that_ran_out_while_reservations_was_stopped_expire_after_it_starts_again(
    client: httpx.Client, auth: dict[str, str], services_restored: None
) -> None:
    hold = _hold(client, auth)
    stack.compose("stop", "reservations")
    _lapse(hold["id"])

    stack.compose("up", "--wait", "--detach", "reservations")

    _wait_expired(client, auth, hold["id"])
    assert _seat_status(client, auth, hold) == "free"


def test_a_payment_accepted_after_the_hold_expired_is_refunded_once_and_confirms_nothing(
    client: httpx.Client, auth: dict[str, str], services_restored: None
) -> None:
    hold = _hold(client, auth)
    stack.compose("stop", "payments")
    assert client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth).status_code == 202
    _lapse(hold["id"])
    _wait_expired(client, auth, hold["id"])

    stack.compose("up", "--wait", "--detach", "payments")

    stack.wait_until(
        lambda: [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["refunded"],
        "the payment to be refunded",
    )
    assert _status(client, auth, hold["id"]) == "expired"
    assert _seat_status(client, auth, hold) == "free"
    # The same messages again, as an at-least-once broker may deliver them: still one refund.
    success_id, success = stack.outbox_message("payments-db", "payment.succeeded", hold["id"])
    refund_id, refund = stack.outbox_message("reservations-db", "payment.refund_requested", hold["id"])
    stack.deliver_again(success_id, "payment.succeeded", success)
    stack.deliver_again(refund_id, "payment.refund_requested", refund)
    stack.wait_until(stack.queues_are_drained, "the broker to hand out the repeated messages")
    assert (
        stack.sql(
            "reservations-db",
            "SELECT count(*) FROM outbox WHERE type = 'payment.refund_requested' "
            f"AND payload->>'reservation_id' = '{hold['id']}'",
        )
        == "1"
    )
    assert [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["refunded"]


def test_a_payment_accepted_in_time_confirms_and_is_never_refunded(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)
    stack.wait_until(lambda: _status(client, auth, hold["id"]) == "confirmed", "the reservation to be confirmed")
    _lapse(hold["id"])

    time.sleep(3)

    assert _status(client, auth, hold["id"]) == "confirmed"
    assert [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["succeeded"]
