"""Unit tests for the MCP OAuth middleware."""
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from starlette.responses import JSONResponse

from src.services.mcp.auth import MCPOAuthMiddleware


async def _inner(scope, receive, send):
    response = JSONResponse({"ok": True})
    await response(scope, receive, send)


def _scope(headers: dict | None = None) -> dict:
    raw = [(k.encode(), v.encode()) for k, v in (headers or {}).items()]
    return {"type": "http", "method": "GET", "path": "/mcp", "query_string": b"", "headers": raw}


def _record(*, expires_in: timedelta = timedelta(hours=1), revoked: bool = False):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    return SimpleNamespace(expires_at=now + expires_in, is_revoked=revoked)


async def _status(token: str | None, record=None) -> tuple[int, dict]:
    """Runs a request through the middleware with `record` as the stored Access token."""
    responses: list[dict] = []

    async def send(msg):
        responses.append(msg)

    @asynccontextmanager
    async def session_maker():
        yield MagicMock()

    headers = {"authorization": f"Bearer {token}"} if token else None
    with patch("src.core.database.async_session_maker", session_maker), \
         patch("src.services.oauth.repository.get_oauth_access_token", AsyncMock(return_value=record)), \
         patch("src.services.oauth.repository.update_oauth_access_token_last_used", AsyncMock()):
        await MCPOAuthMiddleware(_inner)(_scope(headers), AsyncMock(), send)
    start = next(r for r in responses if r["type"] == "http.response.start")
    return start["status"], dict(start["headers"])


class TestMCPOAuthMiddleware:
    async def test_passes_non_http_scope(self):
        await MCPOAuthMiddleware(_inner)({"type": "lifespan"}, AsyncMock(), AsyncMock())

    async def test_rejects_missing_authorization(self):
        status, headers = await _status(None)
        assert status == 401
        assert headers[b"www-authenticate"].startswith(b'Bearer resource_metadata="')

    async def test_rejects_unknown_token_such_as_the_old_static_key(self):
        status, headers = await _status("test-mcp-key", record=None)
        assert status == 401
        assert b"resource_metadata" in headers[b"www-authenticate"]

    async def test_accepts_valid_token(self):
        status, _ = await _status("oauth-tok", _record())
        assert status == 200

    async def test_rejects_expired_token(self):
        status, _ = await _status("oauth-tok", _record(expires_in=timedelta(seconds=-1)))
        assert status == 401

    async def test_rejects_revoked_token(self):
        status, _ = await _status("oauth-tok", _record(revoked=True))
        assert status == 401
