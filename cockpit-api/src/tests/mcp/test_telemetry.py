"""One telemetry record per MCP tool call: through the in-memory client session and over Streamable HTTP."""

import json
import logging
import uuid
from dataclasses import asdict
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from mcp.shared.memory import create_connected_server_and_client_session

from src.core.config import settings
from src.services.mcp import permissions, telemetry
from src.services.mcp.server import mcp
from src.services.mcp.telemetry import ToolCallRecord, mask
from src.tests.mcp.test_permissions_asgi import HEADERS, REAL_CURRENT_USER_ID, _body


class RecordingSink:
    def __init__(self) -> None:
        self.calls: list[ToolCallRecord] = []

    def record(self, call: ToolCallRecord) -> None:
        self.calls.append(call)


class ExplodingSink:
    def record(self, call: ToolCallRecord) -> None:
        raise RuntimeError("sink down")


@pytest.fixture
def sink():
    fake = RecordingSink()
    previous = telemetry.set_sink(fake)
    yield fake
    telemetry.set_sink(previous)


@pytest.fixture
def vault(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "BRAIN_NOTES_PATH", str(tmp_path))
    return tmp_path


async def call(name: str, args: dict):
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return await client.call_tool(name, args)


async def test_successful_call_records_ok_with_tool_user_and_duration(sink, vault, mcp_grants):
    result = await call("brain_list_folders", {})

    assert not result.isError
    [rec] = sink.calls
    assert rec.tool == "brain_list_folders"
    assert rec.outcome == "ok"
    assert rec.user_id == str(mcp_grants.user_id)
    assert rec.duration_ms >= 0
    assert rec.error_code is None and rec.error_message is None


async def test_structured_tool_error_records_its_code(sink, vault):
    result = await call("brain_get_note", {"path": "missing"})

    assert result.isError
    [rec] = sink.calls
    assert (rec.outcome, rec.error_code) == ("tool_error", "not_found")


async def test_validation_failure_records_validation_error_without_argument_values(sink):
    result = await call("vikunja_get_tasks", {"project_id": "secret-value"})

    assert result.isError
    [rec] = sink.calls
    assert rec.outcome == "validation_error"
    assert "project_id" in (rec.error_message or "")
    assert "secret-value" not in json.dumps(asdict(rec))


async def test_permission_denial_records_failure_permission_denied(sink, vault, mcp_grants):
    mcp_grants.admin = False

    await call("brain_list_folders", {})

    [rec] = sink.calls
    assert (rec.outcome, rec.error_code) == ("tool_error", "permission_denied")


async def test_upstream_http_error_records_status_and_masks_message(sink):
    request = httpx.Request("GET", "http://x/y")
    response = httpx.Response(404, request=request)
    error = httpx.HTTPStatusError("not found for a@b.com", request=request, response=response)
    with patch.object(mcp._tool_manager.get_tool("brain_list_folders"), "fn", AsyncMock(side_effect=error)):
        result = await call("brain_list_folders", {})

    assert result.isError
    [rec] = sink.calls
    assert (rec.error_code, rec.http_status, rec.error_message) == ("upstream_error", 404, "HTTP 404")


async def test_unexpected_exception_records_internal_error_with_class_only(sink):
    with patch.object(
        mcp._tool_manager.get_tool("brain_list_folders"), "fn", AsyncMock(side_effect=RuntimeError("secret-note"))
    ):
        result = await call("brain_list_folders", {})

    assert result.isError
    [rec] = sink.calls
    assert (rec.error_code, rec.error_message) == ("internal_error", "RuntimeError")


async def test_unknown_tool_records_unknown_tool(sink):
    await call("no_such_tool", {})

    [rec] = sink.calls
    assert (rec.outcome, rec.error_code) == ("tool_error", "unknown_tool")


async def test_cancelled_call_is_recorded_as_failure(sink):
    import asyncio

    with (
        patch.object(
            mcp._tool_manager.get_tool("brain_list_folders"), "fn", AsyncMock(side_effect=asyncio.CancelledError)
        ),
        pytest.raises(asyncio.CancelledError),
    ):
        await mcp.call_tool("brain_list_folders", {})

    [rec] = sink.calls
    assert (rec.outcome, rec.error_code) == ("tool_error", "cancelled")


async def test_failing_sink_never_changes_the_result_or_raises(vault):
    previous = telemetry.set_sink(ExplodingSink())
    try:
        result = await call("brain_list_folders", {})
    finally:
        telemetry.set_sink(previous)

    assert not result.isError


async def test_default_sink_writes_one_structured_log_line_without_arguments(caplog, vault):
    caplog.set_level(logging.INFO, logger="src.services.mcp.telemetry")

    await call("brain_get_note", {"path": "private-folder/secret-note"})

    lines = [r.getMessage() for r in caplog.records if r.getMessage().startswith("mcp_tool_call ")]
    assert len(lines) == 1
    payload = json.loads(lines[0].removeprefix("mcp_tool_call "))
    assert payload["tool"] == "brain_get_note" and payload["error_code"] == "not_found"
    assert set(payload) == {
        "tool",
        "client_id",
        "client_name",
        "user_id",
        "duration_ms",
        "outcome",
        "error_code",
        "http_status",
        "error_message",
    }
    assert payload["tool"] == "brain_get_note"


async def test_oauth_client_comes_from_the_request_scope_over_http(sink, vault):
    user = uuid.uuid4()

    async def app(scope, receive, send):
        if scope["type"] == "http":
            scope[permissions.MCP_USER_SCOPE_KEY] = str(user)
            scope[permissions.MCP_CLIENT_SCOPE_KEY] = {"id": "client-1", "name": "Claude Code"}
        await inner(scope, receive, send)

    with (
        patch.object(mcp, "_session_manager", None),  # a session manager can run only once per instance
        patch.object(permissions, "current_user_id", REAL_CURRENT_USER_ID),
    ):
        inner = mcp.streamable_http_app()
        async with (
            mcp.session_manager.run(),
            httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as client,
        ):
            init = {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-03-26",
                    "capabilities": {},
                    "clientInfo": {"name": "t", "version": "0"},
                },
            }
            r = await client.post("/mcp", json=init, headers=HEADERS)
            headers = {**HEADERS, "mcp-session-id": r.headers["mcp-session-id"]}
            await client.post("/mcp", json={"jsonrpc": "2.0", "method": "notifications/initialized"}, headers=headers)
            call_msg = {
                "jsonrpc": "2.0",
                "id": 2,
                "method": "tools/call",
                "params": {"name": "brain_list_folders", "arguments": {}},
            }
            _body(await client.post("/mcp", json=call_msg, headers=headers))

    [rec] = sink.calls
    assert (rec.client_id, rec.client_name, rec.user_id) == ("client-1", "Claude Code", str(user))


@pytest.mark.parametrize(
    ("raw", "forbidden"),
    [
        ("contact jan.kowalski@example.com now", "jan.kowalski"),
        ("call +48 600 123 456 please", "600 123"),
        ("iban PL61 1090 1014 0000 0712 1981 2874 failed", "1090 1014"),
        ("card 4111 1111 1111 1111 declined", "4111"),
        ("Authorization: Bearer abcdef1234567890xyz", "abcdef1234567890xyz"),
        ("key sk-abcdef1234567890", "abcdef1234567890"),
        ("jwt eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl", "eyJzdWIi"),
    ],
)
def test_mask_replaces_sensitive_patterns(raw, forbidden):
    assert forbidden not in mask(raw)


def test_mask_keeps_ordinary_text():
    assert mask("Note 'projects/x' not found (status 404)") == "Note 'projects/x' not found (status 404)"
