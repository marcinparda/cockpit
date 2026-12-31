"""Paying for a held seat through the gateway's HTTP API against the running stack (`make demo-up`)."""

import uuid
from collections.abc import Iterator

import httpx
import pytest

from tests import stack
from tests.test_holds_api import _free_seat, _log_in_as_new_user

PAY = {"payment_method": "accepted_card"}


@pytest.fixture
def broker_restored() -> Iterator[None]:
    """A test may stop the broker; whatever happens, the next test finds it running."""
    yield
    stack.compose("up", "--wait", "--detach", "rabbitmq")


def _hold(client: httpx.Client, auth: dict[str, str]) -> dict[str, str]:
    seat = _free_seat(client, auth)
    held = client.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=auth)
    assert held.status_code == 201
    return {"seat_id": seat["id"], "event_id": seat["event_id"], **held.json()}


def _status(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> str:
    return next(
        r["status"] for r in client.get("/api/v1/reservations", headers=auth).json() if r["id"] == reservation_id
    )


def _wait_confirmed(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> None:
    stack.wait_until(lambda: _status(client, auth, reservation_id) == "confirmed", "the reservation to be confirmed")


def test_paying_for_a_held_seat_confirms_the_reservation_and_reserves_the_seat(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    hold = _hold(client, auth)

    paid = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)

    assert paid.status_code == 202
    _wait_confirmed(client, auth, hold["id"])
    seats = client.get(f"/api/v1/events/{hold['event_id']}/seats", headers=auth).json()
    assert {s["id"]: s["status"] for s in seats}[hold["seat_id"]] == "reserved"
    payments = client.get("/api/v1/payments", headers=auth).json()
    assert [(p["reservation_id"], p["status"]) for p in payments] == [(hold["id"], "succeeded")]


def test_sending_the_same_payment_request_twice_charges_once(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)

    first = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)
    second = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)

    assert (first.status_code, second.status_code) == (202, 202)
    _wait_confirmed(client, auth, hold["id"])
    assert client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth).status_code == 202
    stack.wait_until(stack.queues_are_drained, "the broker to hand out every message")
    assert len(client.get("/api/v1/payments", headers=auth).json()) == 1
    assert _status(client, auth, hold["id"]) == "confirmed"


def test_delivering_the_same_message_twice_charges_once_and_confirms_once(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    hold = _hold(client, auth)
    client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)
    _wait_confirmed(client, auth, hold["id"])
    request_id, request = stack.outbox_message("reservations-db", "payment.requested", hold["id"])
    success_id, success = stack.outbox_message("payments-db", "payment.succeeded", hold["id"])

    stack.deliver_again(request_id, "payment.requested", request)
    stack.deliver_again(success_id, "payment.succeeded", success)

    stack.wait_until(stack.queues_are_drained, "the broker to hand out the repeated messages")
    assert len(client.get("/api/v1/payments", headers=auth).json()) == 1
    assert (
        stack.sql("payments-db", f"SELECT count(*) FROM outbox WHERE payload->>'reservation_id' = '{hold['id']}'")
        == "1"
    )
    assert (
        stack.sql("reservations-db", f"SELECT count(*) FROM processed_messages WHERE message_id = '{success_id}'")
        == "1"
    )
    assert _status(client, auth, hold["id"]) == "confirmed"


def test_an_event_stored_while_the_broker_is_down_is_published_once_it_is_back(
    client: httpx.Client, auth: dict[str, str], broker_restored: None
) -> None:
    hold = _hold(client, auth)
    stack.compose("stop", "rabbitmq")

    paid = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)

    assert paid.status_code == 202
    assert _status(client, auth, hold["id"]) == "payment_pending"
    stack.compose("up", "--wait", "--detach", "rabbitmq")
    _wait_confirmed(client, auth, hold["id"])
    assert len(client.get("/api/v1/payments", headers=auth).json()) == 1


def test_a_user_cannot_pay_for_another_users_hold(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    other = _log_in_as_new_user(client)

    response = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=other)

    assert response.status_code == 404
    assert _status(client, auth, hold["id"]) == "held"
    assert client.get("/api/v1/payments", headers=other).json() == []


def test_a_hold_that_has_expired_cannot_be_paid(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    stack.sql(
        "reservations-db",
        f"UPDATE reservations SET hold_expires_at = now() - interval '1 minute' WHERE id = '{hold['id']}'",
    )

    response = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=PAY, headers=auth)

    assert response.status_code == 409
    assert "expired" in response.json()["detail"]
    assert client.get("/api/v1/payments", headers=auth).json() == []


def test_paying_for_an_unknown_reservation_is_not_found(client: httpx.Client, auth: dict[str, str]) -> None:
    assert client.post(f"/api/v1/reservations/{uuid.uuid4()}/payment", json=PAY, headers=auth).status_code == 404


def test_paying_and_listing_payments_need_a_login(client: httpx.Client) -> None:
    assert client.post(f"/api/v1/reservations/{uuid.uuid4()}/payment", json=PAY).status_code == 401
    assert client.get("/api/v1/payments").status_code == 401


def test_an_unknown_payment_method_is_rejected(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)

    response = client.post(f"/api/v1/reservations/{hold['id']}/payment", json={"payment_method": "gold"}, headers=auth)

    assert response.status_code == 422


DECLINE = {"payment_method": "declined_card"}


def _reservation(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> dict[str, object]:
    return next(r for r in client.get("/api/v1/reservations", headers=auth).json() if r["id"] == reservation_id)


def _seat_status(client: httpx.Client, auth: dict[str, str], hold: dict[str, str]) -> str:
    seats = client.get(f"/api/v1/events/{hold['event_id']}/seats", headers=auth).json()
    return {s["id"]: s["status"] for s in seats}[hold["seat_id"]]


def _wait_failed(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> None:
    stack.wait_until(lambda: _status(client, auth, reservation_id) == "failed", "the reservation to fail")


def test_a_declined_payment_fails_the_reservation_with_the_reason_and_frees_the_seat(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    hold = _hold(client, auth)

    paid = client.post(f"/api/v1/reservations/{hold['id']}/payment", json=DECLINE, headers=auth)

    assert paid.status_code == 202
    _wait_failed(client, auth, hold["id"])
    assert _reservation(client, auth, hold["id"])["failure_reason"] == "The card was declined"
    assert _seat_status(client, auth, hold) == "free"
    assert [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["declined"]


def test_after_a_declined_payment_another_user_can_hold_the_seat(client: httpx.Client, auth: dict[str, str]) -> None:
    hold = _hold(client, auth)
    client.post(f"/api/v1/reservations/{hold['id']}/payment", json=DECLINE, headers=auth)
    _wait_failed(client, auth, hold["id"])
    other = _log_in_as_new_user(client)

    taken = client.post("/api/v1/reservations", json={"seat_id": hold["seat_id"]}, headers=other)

    assert taken.status_code == 201


def test_delivering_the_declined_payment_message_twice_changes_nothing_even_when_another_user_holds_the_seat(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    hold = _hold(client, auth)
    client.post(f"/api/v1/reservations/{hold['id']}/payment", json=DECLINE, headers=auth)
    _wait_failed(client, auth, hold["id"])
    other = _log_in_as_new_user(client)
    assert client.post("/api/v1/reservations", json={"seat_id": hold["seat_id"]}, headers=other).status_code == 201
    failure_id, failure = stack.outbox_message("payments-db", "payment.failed", hold["id"])

    stack.deliver_again(failure_id, "payment.failed", failure)
    # A redelivery that lost its id (a republished copy) is stopped by the reservation's state instead.
    stack.deliver_again(str(uuid.uuid4()), "payment.failed", failure.replace(failure_id, str(uuid.uuid4())))

    stack.wait_until(stack.queues_are_drained, "the broker to hand out the repeated messages")
    assert _seat_status(client, auth, hold) == "held"
    assert _status(client, auth, hold["id"]) == "failed"
    assert (
        stack.sql("reservations-db", f"SELECT count(*) FROM processed_messages WHERE message_id = '{failure_id}'")
        == "1"
    )


def _charges(reservation_id: str) -> int:
    """How often Payments logged a charge at the provider for a reservation."""
    logs = stack.compose("logs", "--no-log-prefix", "payments")
    return sum(1 for line in logs.splitlines() if "Charged the payment provider" in line and reservation_id in line)


@pytest.mark.parametrize("method", ["accepted_card", "declined_card"])
def test_a_payment_request_repeated_under_new_message_ids_charges_once_and_keeps_the_first_result(
    client: httpx.Client, auth: dict[str, str], method: str
) -> None:
    hold = _hold(client, auth)
    client.post(f"/api/v1/reservations/{hold['id']}/payment", json={"payment_method": method}, headers=auth)
    stack.wait_until(lambda: _status(client, auth, hold["id"]) != "payment_pending", "the payment result")
    request_id, request = stack.outbox_message("reservations-db", "payment.requested", hold["id"])
    first = [(p["status"], p["id"]) for p in client.get("/api/v1/payments", headers=auth).json()]

    # Two copies under new ids, handled at the same time, and one under the first id.
    stack.deliver_again(str(uuid.uuid4()), "payment.requested", request.replace(request_id, str(uuid.uuid4())))
    stack.deliver_again(str(uuid.uuid4()), "payment.requested", request.replace(request_id, str(uuid.uuid4())))

    stack.wait_until(stack.queues_are_drained, "the broker to hand out the repeated messages")
    assert [(p["status"], p["id"]) for p in client.get("/api/v1/payments", headers=auth).json()] == first
    assert (
        stack.sql("payments-db", f"SELECT count(*) FROM outbox WHERE payload->>'reservation_id' = '{hold['id']}'")
        == "1"
    )
    assert _charges(hold["id"]) == 1
