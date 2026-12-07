"""The user the middleware stores in the ASGI scope reaches the tool check over real Streamable HTTP."""

import json
import uuid
from unittest.mock import patch

import httpx

from src.services.mcp import permissions
from src.services.mcp.server import mcp

REAL_CURRENT_USER_ID = permissions.current_user_id  # the conftest stub replaces it per test
HEADERS = {"accept": "application/json, text/event-stream", "content-type": "application/json"}


def _body(resp: httpx.Response) -> dict:
    text = resp.text
    if resp.headers["content-type"].startswith("text/event-stream"):
        text = next(line[6:] for line in text.splitlines() if line.startswith("data: "))
    return json.loads(text)


async def _call_tool_over_http(*users: uuid.UUID | None) -> list[dict]:
    """One tools/call per entry; each request carries that user in its ASGI scope (None = no user)."""
    inner = mcp.streamable_http_app()
    current: list[uuid.UUID | None] = [None]

    async def app(scope, receive, send):
        if current[0] is not None and scope["type"] == "http":
            scope[permissions.MCP_USER_SCOPE_KEY] = str(current[0])
        await inner(scope, receive, send)

    results = []
    async with mcp.session_manager.run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as client:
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
            for i, user in enumerate(users, start=2):
                current[0] = user
                call = {
                    "jsonrpc": "2.0",
                    "id": i,
                    "method": "tools/call",
                    "params": {"name": "brain_list_folders", "arguments": {}},
                }
                results.append(_body(await client.post("/mcp", json=call, headers=headers))["result"])
    return results


async def test_each_request_is_checked_against_its_own_scope_user(mcp_grants, tmp_path, monkeypatch):
    """Same MCP session, two requests: the user must come from the request, never from the session."""
    monkeypatch.setattr("src.core.config.settings.BRAIN_NOTES_PATH", str(tmp_path))
    mcp_grants.admin = False
    first, second = uuid.uuid4(), uuid.uuid4()
    checked: list[uuid.UUID] = []

    async def has_permission(db, uid, feature, action):
        checked.append(uid)
        return uid == first

    with (
        patch.object(permissions, "current_user_id", REAL_CURRENT_USER_ID),
        patch("src.services.mcp.permissions.permissions_service.has_user_permission", has_permission),
    ):
        allowed, denied, anonymous = await _call_tool_over_http(first, second, None)
    assert not allowed.get("isError")
    assert denied["isError"] is True and denied["content"][0]["text"] == "permission denied: brain.read"
    assert anonymous["isError"] is True
    assert checked == [first, second]
