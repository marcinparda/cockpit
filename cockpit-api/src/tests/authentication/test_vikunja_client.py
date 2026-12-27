"""Unit tests for Vikunja client."""

import time

import httpx
import pytest
import respx
from fakeredis.aioredis import FakeRedis
from jose import jwt

from src.core.config import settings
from src.services.vikunja.client import VikunjaLoginError, make_vikunja_client

BASE = "http://vikunja.test"
TOKEN_KEY = "vikunja:auth_token"


def make_jwt(expires_in: int) -> str:
    return jwt.encode({"id": 1, "exp": int(time.time()) + expires_in}, "secret", algorithm="HS256")


def bearer(request: httpx.Request) -> str:
    return request.headers["Authorization"].removeprefix("Bearer ")


@pytest.fixture(autouse=True)
def vikunja_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", BASE)


class TestMakeVikunjaClient:
    async def test_logs_in_and_sends_the_token(self) -> None:
        token = make_jwt(600)
        with respx.mock() as router:
            router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": token}))
            projects = router.get(f"{BASE}/projects").mock(return_value=httpx.Response(200, json=[]))
            async with make_vikunja_client(FakeRedis()) as c:
                resp = await c.get("/projects")

        assert resp.status_code == 200
        assert bearer(projects.calls.last.request) == token

    async def test_reuses_the_cached_token_without_logging_in(self) -> None:
        redis = FakeRedis()
        cached = make_jwt(600)
        await redis.set(TOKEN_KEY, cached)
        with respx.mock(assert_all_called=False) as router:
            login = router.post(f"{BASE}/login")
            projects = router.get(f"{BASE}/projects").mock(return_value=httpx.Response(200, json=[]))
            async with make_vikunja_client(redis) as c:
                await c.get("/projects")

        assert not login.called
        assert bearer(projects.calls.last.request) == cached

    async def test_caches_the_token_only_until_shortly_before_it_expires(self) -> None:
        redis = FakeRedis()
        with respx.mock() as router:
            router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": make_jwt(600)}))
            router.get(f"{BASE}/projects").mock(return_value=httpx.Response(200, json=[]))
            async with make_vikunja_client(redis) as c:
                await c.get("/projects")

        assert 0 < await redis.ttl(TOKEN_KEY) < 600

    async def test_does_not_cache_a_token_without_a_readable_expiry(self) -> None:
        redis = FakeRedis()
        with respx.mock() as router:
            router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": "opaque"}))
            router.get(f"{BASE}/projects").mock(return_value=httpx.Response(200, json=[]))
            async with make_vikunja_client(redis) as c:
                await c.get("/projects")

        assert await redis.get(TOKEN_KEY) is None

    async def test_logs_in_again_and_retries_when_the_cached_token_is_rejected(self) -> None:
        redis = FakeRedis()
        await redis.set(TOKEN_KEY, "expired")
        fresh = make_jwt(600)
        with respx.mock() as router:
            router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": fresh}))
            projects = router.get(f"{BASE}/projects").mock(
                side_effect=lambda req: httpx.Response(200 if bearer(req) == fresh else 401, json=[])
            )
            async with make_vikunja_client(redis) as c:
                resp = await c.get("/projects")

        assert resp.status_code == 200
        assert projects.call_count == 2
        assert (await redis.get(TOKEN_KEY)).decode() == fresh

    async def test_returns_the_401_when_a_fresh_token_is_rejected_too(self) -> None:
        with respx.mock() as router:
            login = router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": make_jwt(600)}))
            router.get(f"{BASE}/projects").mock(return_value=httpx.Response(401))
            async with make_vikunja_client(FakeRedis()) as c:
                resp = await c.get("/projects")

        assert resp.status_code == 401
        assert login.call_count == 1

    async def test_raises_when_login_fails(self) -> None:
        with respx.mock() as router:
            router.post(f"{BASE}/login").mock(return_value=httpx.Response(401))
            async with make_vikunja_client(FakeRedis()) as c:
                with pytest.raises(VikunjaLoginError) as exc:
                    await c.get("/projects")

        assert exc.value.response.status_code == 401

    async def test_logs_in_on_every_client_without_redis(self) -> None:
        with respx.mock() as router:
            login = router.post(f"{BASE}/login").mock(return_value=httpx.Response(200, json={"token": make_jwt(600)}))
            router.get(f"{BASE}/projects").mock(return_value=httpx.Response(200, json=[]))
            for _ in range(2):
                async with make_vikunja_client() as c:
                    await c.get("/projects")

        assert login.call_count == 2
