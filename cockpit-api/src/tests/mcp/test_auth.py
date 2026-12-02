"""Unit tests for the MCP OAuth middleware."""
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import uuid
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
    return SimpleNamespace(expires_at=now + expires_in, is_revoked=revoked, user_id=uuid.uuid4())


async def _status(token: str | None, record=None, door: bool = True, seen: list | None = None) -> tuple[int, dict]:
    """Runs a request through the middleware with `record` as the stored Access token."""
    responses: list[dict] = []

    async def inner(scope, receive, send):
        if seen is not None:
            seen.append(scope.get("mcp_user_id"))
        await _inner(scope, receive, send)

    async def send(msg):
        responses.append(msg)

    @asynccontextmanager
    async def session_maker():
        yield MagicMock()

    headers = {"authorization": f"Bearer {token}"} if token else None
    with patch("src.core.database.async_session_maker", session_maker), \
         patch("src.services.oauth.repository.get_oauth_access_token", AsyncMock(return_value=record)), \
         patch("src.services.oauth.repository.update_oauth_access_token_last_used", AsyncMock()), \
         patch("src.services.mcp.auth.user_has_permission", AsyncMock(return_value=door)):
        await MCPOAuthMiddleware(inner)(_scope(headers), AsyncMock(), send)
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

    async def test_exposes_the_token_user_to_handlers(self):
        record, seen = _record(), []
        status, _ = await _status("oauth-tok", record, seen=seen)
        assert status == 200
        assert seen == [str(record.user_id)]

    async def test_valid_token_without_mcp_read_gets_403_before_the_app_runs(self):
        seen: list = []
        status, _ = await _status("oauth-tok", _record(), door=False, seen=seen)
        assert status == 403
        assert seen == []
