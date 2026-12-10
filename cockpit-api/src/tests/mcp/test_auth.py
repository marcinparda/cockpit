"""Unit tests for the MCP OAuth middleware."""

import uuid
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from starlette.responses import JSONResponse

from src.services.authorization.permissions import service as permissions_service
from src.services.mcp.auth import MCPOAuthMiddleware

REAL_HAS_USER_PERMISSION = permissions_service.has_user_permission  # conftest stubs it per test


async def _inner(scope, receive, send):
    response = JSONResponse({"ok": True})
    await response(scope, receive, send)


def _scope(headers: dict | None = None) -> dict:
    raw = [(k.encode(), v.encode()) for k, v in (headers or {}).items()]
    return {"type": "http", "method": "GET", "path": "/mcp", "query_string": b"", "headers": raw}


def _record(*, expires_in: timedelta = timedelta(hours=1), revoked: bool = False):
    now = datetime.now(UTC).replace(tzinfo=None)
    return SimpleNamespace(expires_at=now + expires_in, is_revoked=revoked, user_id=uuid.uuid4(), client_id="client-1")


async def _status(
    token: str | None, record=None, door: bool | Exception = True, seen: list | None = None
) -> tuple[int, dict]:
    """Runs a request through the middleware with `record` as the stored Access token."""
    responses: list[dict] = []

    async def inner(scope, receive, send):
        if seen is not None:
            seen.append((scope.get("mcp_user_id"), scope.get("mcp_oauth_client")))
        await _inner(scope, receive, send)

    async def send(msg):
        responses.append(msg)

    @asynccontextmanager
    async def session_maker():
        yield MagicMock()

    headers = {"authorization": f"Bearer {token}"} if token else None
    with (
        patch("src.core.database.async_session_maker", session_maker),
        patch("src.services.oauth.repository.get_oauth_access_token", AsyncMock(return_value=record)),
        patch("src.services.oauth.repository.update_oauth_access_token_last_used", AsyncMock()),
        patch(
            "src.services.oauth.repository.get_oauth_client_by_client_id",
            AsyncMock(return_value=SimpleNamespace(client_name="Claude Code")),
        ),
        patch(
            "src.services.mcp.auth.user_has_permission",
            AsyncMock(return_value=door, side_effect=door if isinstance(door, Exception) else None),
        ),
    ):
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
        record = _record()
        seen: list[tuple] = []
        status, _ = await _status("oauth-tok", record, seen=seen)
        assert status == 200
        assert seen == [(str(record.user_id), {"id": "client-1", "name": "Claude Code"})]

    async def test_valid_token_without_mcp_read_gets_403_before_the_app_runs(self):
        seen: list = []
        status, _ = await _status("oauth-tok", _record(), door=False, seen=seen)
        assert status == 403
        assert seen == []

    async def test_database_failure_is_503_not_a_bad_token(self):
        responses: list[dict] = []

        async def send(msg):
            responses.append(msg)

        with patch("src.core.database.async_session_maker", side_effect=RuntimeError("db down")):
            await MCPOAuthMiddleware(_inner)(_scope({"authorization": "Bearer oauth-tok"}), AsyncMock(), send)
        assert responses[0]["status"] == 503

    async def test_permission_lookup_failure_is_503(self):
        status, _ = await _status("oauth-tok", _record(), door=RuntimeError("db down"))
        assert status == 503


class TestDoorForInactiveUsers:
    """The real `has_user_permission` rules, not a stubbed boolean: an inactive Admin still gets 403."""

    async def test_inactive_admin_gets_403(self):
        from src.services.authorization.roles.enums import Roles

        inactive_admin = SimpleNamespace(is_active=False, role=SimpleNamespace(name=Roles.ADMIN.value))
        responses: list[dict] = []

        async def send(msg):
            responses.append(msg)

        @asynccontextmanager
        async def session_maker():
            yield MagicMock()

        with (
            patch("src.core.database.async_session_maker", session_maker),
            patch("src.services.mcp.permissions.database.async_session_maker", session_maker),
            patch("src.services.oauth.repository.get_oauth_access_token", AsyncMock(return_value=_record())),
            patch("src.services.oauth.repository.update_oauth_access_token_last_used", AsyncMock()),
            patch("src.services.oauth.repository.get_oauth_client_by_client_id", AsyncMock(return_value=None)),
            patch("src.services.authorization.permissions.service.has_user_permission", REAL_HAS_USER_PERMISSION),
            patch(
                "src.services.authorization.permissions.service.users_repository.get_user_by_id",
                AsyncMock(return_value=inactive_admin),
            ),
        ):
            await MCPOAuthMiddleware(_inner)(_scope({"authorization": "Bearer oauth-tok"}), AsyncMock(), send)
        assert responses[0]["status"] == 403
