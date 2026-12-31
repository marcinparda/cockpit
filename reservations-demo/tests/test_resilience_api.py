"""Surviving a service that fails mid-reservation, and following one request through the logs, against the running
stack (`make demo-up`)."""

import json
import subprocess
import uuid
from collections.abc import Iterator

import httpx
import pytest

from tests import stack
from tests.test_payments_api import PAY, _hold, _status, _wait_confirmed

SERVICES = ("gateway", "reservations", "payments")


@pytest.fixture
def stack_restored() -> Iterator[None]:
    """A test may stop services; whatever happens, the next test finds the stack running."""
    yield
    stack.compose("up", "--wait", "--detach", "payments-db", "reservations", "payments")


def _pay(client: httpx.Client, auth: dict[str, str], reservation_id: str) -> httpx.Response:
    return client.post(f"/api/v1/reservations/{reservation_id}/payment", json=PAY, headers=auth)


def _dead_letters() -> str:
    return "".join(stack.compose("exec", "-T", service, "python", "-m", "app.dlq", "list") for service in SERVICES[1:])


def test_with_payments_stopped_after_paying_the_reservation_is_confirmed_once_it_is_back_and_charged_once(
    client: httpx.Client, auth: dict[str, str], stack_restored: None
) -> None:
    hold = _hold(client, auth)
    stack.compose("stop", "payments")

    assert _pay(client, auth, hold["id"]).status_code == 202

    assert _status(client, auth, hold["id"]) == "payment_pending"
    stack.compose("up", "--wait", "--detach", "payments")
    _wait_confirmed(client, auth, hold["id"])
    stack.wait_until(stack.queues_are_drained, "the broker to hand out every message")
    assert [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["succeeded"]


def test_with_reservations_stopped_before_it_handles_the_payment_result_the_reservation_is_confirmed_once_it_is_back(
    client: httpx.Client, auth: dict[str, str], stack_restored: None
) -> None:
    hold = _hold(client, auth)
    stack.compose("stop", "payments")
    _pay(client, auth, hold["id"])
    stack.compose("stop", "reservations")
    stack.compose("up", "--wait", "--detach", "payments")
    stack.wait_until(
        lambda: (
            stack.sql("payments-db", "SELECT count(*) FROM payments WHERE status = 'succeeded'") != "0"
            and stack.sql("payments-db", "SELECT count(*) FROM outbox WHERE published_at IS NULL") == "0"
        ),
        "Payments to charge and publish its result",
    )

    stack.compose("up", "--wait", "--detach", "reservations")

    _wait_confirmed(client, auth, hold["id"])
    stack.wait_until(stack.queues_are_drained, "the broker to hand out every message")
    assert [p["status"] for p in client.get("/api/v1/payments", headers=auth).json()] == ["succeeded"]


def test_a_message_that_keeps_failing_lands_in_the_dead_letter_queue_and_can_be_sent_back(
    client: httpx.Client, auth: dict[str, str], stack_restored: None
) -> None:
    other = _hold(client, auth)
    hold = _hold(client, auth)
    stack.compose("stop", "payments-db")
    _pay(client, auth, hold["id"])
    message_id, _ = stack.outbox_message("reservations-db", "payment.requested", hold["id"])
    stack.wait_until(lambda: message_id in _dead_letters(), "the message to be dead-lettered", seconds=60)

    listing = _dead_letters()

    assert f"payments.payment-requests message_id={message_id} payment.requested" in listing
    assert "attempts=4" in listing
    stack.compose("up", "--wait", "--detach", "payments-db", "payments")
    # Another message is not held up by the dead one.
    assert _pay(client, auth, other["id"]).status_code == 202
    _wait_confirmed(client, auth, other["id"])
    assert _status(client, auth, hold["id"]) == "payment_pending"
    sent_back = stack.compose("exec", "-T", "payments", "python", "-m", "app.dlq", "requeue")
    assert message_id in sent_back
    _wait_confirmed(client, auth, hold["id"])
    assert message_id not in _dead_letters()
    assert sorted(p["status"] for p in client.get("/api/v1/payments", headers=auth).json()) == ["succeeded"] * 2


def test_a_request_has_one_identifier_in_the_response_the_events_and_the_logs_of_every_service(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    hold = _hold(client, auth)

    paid = _pay(client, auth, hold["id"])

    request_id = paid.headers["X-Request-ID"]
    assert request_id
    _wait_confirmed(client, auth, hold["id"])
    _, request = stack.outbox_message("reservations-db", "payment.requested", hold["id"])
    assert json.loads(request)["request_id"] == request_id
    _, result = stack.outbox_message("payments-db", "payment.succeeded", hold["id"])
    assert json.loads(result)["request_id"] == request_id
    for service in SERVICES:
        logs = stack.compose("logs", "--no-log-prefix", service)
        assert f'"request_id": "{request_id}"' in logs, service


def test_every_response_carries_a_request_identifier_even_a_refused_one(client: httpx.Client) -> None:
    refused = client.get("/api/v1/events")
    other = client.get("/api/v1/events")

    assert refused.status_code == 401
    assert refused.headers["X-Request-ID"] != other.headers["X-Request-ID"]


def test_a_client_cannot_choose_the_request_identifier(client: httpx.Client) -> None:
    response = client.get("/health", headers={"X-Request-ID": "chosen-by-the-client"})

    assert response.headers["X-Request-ID"] != "chosen-by-the-client"


def test_logs_contain_no_login_tokens(client: httpx.Client, auth: dict[str, str]) -> None:
    token = auth["Authorization"].removeprefix("Bearer ")
    client.get("/api/v1/reservations", headers=auth)
    client.get("/api/v1/events", headers={"Authorization": "Bearer tampered-token"})

    for service in SERVICES:
        logs = stack.compose("logs", "--no-log-prefix", service)
        assert token not in logs, service
        assert "tampered-token" not in logs, service


def _publish_broken(message_id: str, body: str) -> None:
    stack.deliver_again(message_id, "payment.requested", body)


def test_a_message_no_contract_describes_lands_in_the_dead_letter_queue_without_retries_and_can_be_sent_back_alone(
    client: httpx.Client, auth: dict[str, str], stack_restored: None
) -> None:
    broken, other = str(uuid.uuid4()), str(uuid.uuid4())
    _publish_broken(broken, "this is not an envelope")
    _publish_broken(other, "neither is this")
    stack.wait_until(lambda: broken in _dead_letters() and other in _dead_letters(), "both to be dead-lettered")

    listing = _dead_letters()

    assert f"payments.payment-requests message_id={broken} not a message envelope attempts=1" in listing
    assert "error=" in listing
    # Looking did not take them off the queue: a second look finds them again.
    assert broken in _dead_letters()
    sent_back = stack.compose("exec", "-T", "payments", "python", "-m", "app.dlq", "requeue", broken)
    assert broken in sent_back
    # It fails again, is dead-lettered again, and the other message was not touched meanwhile.
    stack.wait_until(lambda: broken in _dead_letters() and other in _dead_letters(), "the message to fail again")


def test_sending_back_an_unknown_message_id_sends_nothing_and_fails(stack_restored: None) -> None:
    unknown = str(uuid.uuid4())

    result = subprocess.run(
        ["docker", "compose", "exec", "-T", "payments", "python", "-m", "app.dlq", "requeue", unknown],
        cwd=stack.COMPOSE_DIR,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0
    assert "nothing was sent back" in result.stderr
