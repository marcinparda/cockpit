import os
import uuid
from collections.abc import Iterator

import httpx
import pytest

GATEWAY_URL = os.environ.get("GATEWAY_URL", "http://localhost:8400")
# The development secret of docker-compose.yml: tests forge an expired login with it.
SESSION_SECRET = "reservations-demo-local-secret"


@pytest.fixture
def client() -> Iterator[httpx.Client]:
    with httpx.Client(base_url=GATEWAY_URL, timeout=10) as http:
        yield http


@pytest.fixture
def user(client: httpx.Client) -> dict[str, str]:
    response = client.post("/api/v1/users", json={"name": f"user-{uuid.uuid4().hex[:8]}"})
    assert response.status_code == 201
    return dict(response.json())


@pytest.fixture
def auth(client: httpx.Client, user: dict[str, str]) -> dict[str, str]:
    response = client.post("/api/v1/sessions", json={"user_id": user["id"]})
    assert response.status_code == 201
    return {"Authorization": f"Bearer {response.json()['token']}"}
