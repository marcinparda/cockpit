"""The gateway's HTTP API against the running stack (`make demo-up`)."""

import uuid

import httpx
from app import tokens

from tests.conftest import SESSION_SECRET


def test_creates_lists_and_logs_in_artificial_users_without_a_login(client: httpx.Client) -> None:
    name = f"user-{uuid.uuid4().hex[:8]}"
    created = client.post("/api/v1/users", json={"name": name})
    assert created.status_code == 201

    listed = client.get("/api/v1/users")
    assert listed.status_code == 200
    assert created.json()["id"] in [u["id"] for u in listed.json()]

    session = client.post("/api/v1/sessions", json={"user_id": created.json()["id"]})
    assert session.status_code == 201
    assert session.json()["user"]["name"] == name


def test_logging_in_as_an_unknown_user_is_not_found(client: httpx.Client) -> None:
    assert client.post("/api/v1/sessions", json={"user_id": str(uuid.uuid4())}).status_code == 404


def test_a_logged_in_user_sees_the_seeded_events_and_the_state_of_each_seat(
    client: httpx.Client, auth: dict[str, str]
) -> None:
    events = client.get("/api/v1/events", headers=auth)
    assert events.status_code == 200
    names = [e["name"] for e in events.json()]
    assert {"Jazz at the Old Harbour", "Midsummer Symphony", "Indie Night"} <= set(names)

    seats = client.get(f"/api/v1/events/{events.json()[0]['id']}/seats", headers=auth)
    assert seats.status_code == 200
    states = {s["label"]: s["status"] for s in seats.json()}
    assert states["A1"] == "reserved"
    assert states["B3"] == "held"
    assert states["C6"] == "free"


def test_an_unknown_event_is_not_found(client: httpx.Client, auth: dict[str, str]) -> None:
    assert client.get(f"/api/v1/events/{uuid.uuid4()}/seats", headers=auth).status_code == 404


def test_requests_without_a_valid_login_are_rejected(client: httpx.Client, user: dict[str, str]) -> None:
    expired, _ = tokens.issue(uuid.UUID(user["id"]), SESSION_SECRET, ttl_seconds=60, now=0)
    forged, _ = tokens.issue(uuid.UUID(user["id"]), "another-secret", ttl_seconds=3600)
    unknown_user, _ = tokens.issue(uuid.uuid4(), SESSION_SECRET, ttl_seconds=3600)
    for headers in (
        {},
        {"Authorization": "Bearer garbage"},
        {"Authorization": f"Bearer {expired}"},
        {"Authorization": f"Bearer {forged}"},
        {"Authorization": f"Bearer {unknown_user}"},
    ):
        assert client.get("/api/v1/events", headers=headers).status_code == 401
        assert client.get(f"/api/v1/events/{uuid.uuid4()}/seats", headers=headers).status_code == 401


def test_a_blank_user_name_is_rejected(client: httpx.Client) -> None:
    assert client.post("/api/v1/users", json={"name": "   "}).status_code == 422
