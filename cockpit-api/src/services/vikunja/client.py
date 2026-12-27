import time
from collections.abc import AsyncGenerator

import httpx
from jose import JWTError, jwt
from redis.asyncio import Redis

from src.core.config import settings

_VIKUNJA_TOKEN_REDIS_KEY = "vikunja:auth_token"
_VIKUNJA_TOKEN_MAX_TTL = 3600
# Drop the cached token this long before Vikunja's own expiry, so a request never carries a token about to lapse.
_VIKUNJA_TOKEN_EXPIRY_MARGIN = 60


class VikunjaLoginError(httpx.HTTPStatusError):
    """`POST /login` to Vikunja failed: Cockpit's own credentials, not the request it was making."""


def _cache_ttl(token: str) -> int | None:
    """Seconds to cache the token: until shortly before its `exp`. None when it should not be cached."""
    try:
        exp = jwt.get_unverified_claims(token).get("exp")
    except JWTError:
        return None
    if not isinstance(exp, int | float):
        return None
    ttl = min(int(exp - time.time()) - _VIKUNJA_TOKEN_EXPIRY_MARGIN, _VIKUNJA_TOKEN_MAX_TTL)
    return ttl if ttl > 0 else None


async def _login() -> str:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            f"{settings.VIKUNJA_BASE_URL}/login",
            json={"username": settings.VIKUNJA_USERNAME, "password": settings.VIKUNJA_PASSWORD},
        )
    if resp.is_error:
        raise VikunjaLoginError(f"Vikunja login failed: {resp.status_code}", request=resp.request, response=resp)
    token: str = resp.json()["token"]
    return token


class _VikunjaAuth(httpx.Auth):
    """Bearer auth from Vikunja's `/login`, cached in Redis. Vikunja 2.x login tokens are short-lived,
    so a 401 on a cached token replaces it with a fresh login and retries the request once."""

    def __init__(self, redis_client: Redis | None) -> None:
        self._redis = redis_client

    async def _cached_token(self) -> str | None:
        if self._redis is None:
            return None
        cached = await self._redis.get(_VIKUNJA_TOKEN_REDIS_KEY)
        if not cached:
            return None
        return cached if isinstance(cached, str) else cached.decode()

    async def _fresh_token(self) -> str:
        token = await _login()
        if self._redis is not None:
            ttl = _cache_ttl(token)
            if ttl is None:
                await self._redis.delete(_VIKUNJA_TOKEN_REDIS_KEY)
            else:
                await self._redis.set(_VIKUNJA_TOKEN_REDIS_KEY, token, ex=ttl)
        return token

    async def async_auth_flow(self, request: httpx.Request) -> AsyncGenerator[httpx.Request, httpx.Response]:
        cached = await self._cached_token()
        request.headers["Authorization"] = f"Bearer {cached or await self._fresh_token()}"
        response = yield request
        if cached and response.status_code == httpx.codes.UNAUTHORIZED:
            request.headers["Authorization"] = f"Bearer {await self._fresh_token()}"
            yield request


def make_vikunja_client(redis_client: Redis | None = None) -> httpx.AsyncClient:
    """An httpx client for Vikunja's API that logs in on its own. Without Redis it logs in on every client."""
    return httpx.AsyncClient(
        base_url=settings.VIKUNJA_BASE_URL,
        auth=_VikunjaAuth(redis_client),
        timeout=10.0,
    )
