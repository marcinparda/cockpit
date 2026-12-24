"""Holding a seat through the gateway's HTTP API against the running stack (`make demo-up`)."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import httpx

from tests.conftest import GATEWAY_URL


def _log_in_as_new_user(client: httpx.Client) -> dict[str, str]:
    user = client.post("/api/v1/users", json={"name": f"user-{uuid.uuid4().hex[:8]}"}).json()
    token = client.post("/api/v1/sessions", json={"user_id": user["id"]}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def _free_seat(client: httpx.Client, auth: dict[str, str]) -> dict[str, str]:
    """A seat nobody has taken yet: each test takes its own so tests don't depend on each other."""
    for event in client.get("/api/v1/events", headers=auth).json():
        for seat in client.get(f"/api/v1/events/{event['id']}/seats", headers=auth).json():
            if seat["status"] == "free":
                return {"event_id": event["id"], **seat}
    raise AssertionError("no free seat left: restart the stack")


def test_a_user_holds_a_free_seat_and_sees_the_hold_with_its_remaining_time(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    seat = _free_seat(client, auth)

    held = client.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=auth)

    assert held.status_code == 201
    assert held.json()["seat_label"] == seat["label"]
    assert held.json()["status"] == "held"
    mine = client.get("/api/v1/reservations", headers=auth).json()
    assert [r["id"] for r in mine] == [held.json()["id"]]
    assert 0 < mine[0]["seconds_left"] <= 300


def test_a_held_seat_shows_as_unavailable_to_other_users(client: httpx.Client, auth: dict[str, str]) -> None:
    seat = _free_seat(client, auth)
    client.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=auth)

    other = _log_in_as_new_user(client)
    seats = client.get(f"/api/v1/events/{seat['event_id']}/seats", headers=other).json()
    assert {s["id"]: s["status"] for s in seats}[seat["id"]] == "held"
    assert client.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=other).status_code == 409


def test_of_many_simultaneous_requests_for_one_seat_exactly_one_succeeds(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    seat = _free_seat(client, auth)
    users = [_log_in_as_new_user(client) for _ in range(20)]

    def attempt(headers: dict[str, str]) -> int:
        # A client of its own per request, so the requests open separate connections and reach different instances.
        with httpx.Client(base_url=GATEWAY_URL, timeout=20) as http:
            return http.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=headers).status_code

    with ThreadPoolExecutor(max_workers=len(users)) as pool:
        codes = list(pool.map(attempt, users))

    assert sorted(codes) == [201] + [409] * 19


def test_a_user_sees_only_their_own_reservations(client: httpx.Client, auth: dict[str, str]) -> None:
    seat = _free_seat(client, auth)
    client.post("/api/v1/reservations", json={"seat_id": seat["id"]}, headers=auth)

    assert client.get("/api/v1/reservations", headers=_log_in_as_new_user(client)).json() == []


def test_a_request_body_cannot_name_another_holder(client: httpx.Client, auth: dict[str, str]) -> None:
    seat = _free_seat(client, auth)
    victim = client.post("/api/v1/users", json={"name": "victim"}).json()

    client.post("/api/v1/reservations", json={"seat_id": seat["id"], "user_id": victim["id"]}, headers=auth)

    assert len(client.get("/api/v1/reservations", headers=auth).json()) == 1


def test_holding_an_unknown_seat_is_not_found(client: httpx.Client, auth: dict[str, str]) -> None:
    assert client.post("/api/v1/reservations", json={"seat_id": str(uuid.uuid4())}, headers=auth).status_code == 404


def test_holding_and_listing_need_a_login(client: httpx.Client) -> None:
    assert client.post("/api/v1/reservations", json={"seat_id": str(uuid.uuid4())}).status_code == 401
    assert client.get("/api/v1/reservations").status_code == 401
