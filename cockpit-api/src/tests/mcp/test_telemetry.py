"""One telemetry record per MCP tool call: through the in-memory client session and over Streamable HTTP."""

import asyncio
import json
import logging
import re
import threading
import time
import uuid
from dataclasses import asdict
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from langfuse import Langfuse
from mcp.shared.memory import create_connected_server_and_client_session
from opentelemetry.sdk.trace.export import SpanExporter, SpanExportResult
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from src.core.config import settings
from src.services.mcp import permissions, telemetry
from src.services.mcp.server import mcp
from src.services.mcp.telemetry import ToolCallRecord, mask
from src.tests.factories import make_tool_call_record as make_record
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


def patched_list_folders(fn):
    """Replace the `brain_list_folders` tool's function for the duration of the `with` block."""
    return patch.object(mcp._tool_manager.get_tool("brain_list_folders"), "fn", fn)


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
    with patched_list_folders(AsyncMock(side_effect=error)):
        result = await call("brain_list_folders", {})

    assert result.isError
    [rec] = sink.calls
    assert (rec.error_code, rec.http_status, rec.error_message) == ("upstream_error", 404, "HTTP 404")


async def test_unexpected_exception_records_internal_error_with_class_only(sink):
    with patched_list_folders(AsyncMock(side_effect=RuntimeError("secret-note"))):
        result = await call("brain_list_folders", {})

    assert result.isError
    [rec] = sink.calls
    assert (rec.error_code, rec.error_message) == ("internal_error", "RuntimeError")


async def test_unknown_tool_records_unknown_tool(sink):
    await call("no_such_tool", {})

    [rec] = sink.calls
    assert (rec.outcome, rec.error_code) == ("tool_error", "unknown_tool")


async def test_cancelled_call_is_recorded_as_failure(sink):
    with (
        patched_list_folders(AsyncMock(side_effect=asyncio.CancelledError)),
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
        "trace_id",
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
        ("key sk-test-value", "test-value"),
        ("jwt eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl", "eyJzdWIi"),
    ],
)
def test_mask_replaces_sensitive_patterns(raw, forbidden):
    assert forbidden not in mask(raw)


def test_mask_keeps_ordinary_text():
    assert mask("Note 'projects/x' not found (status 404)") == "Note 'projects/x' not found (status 404)"


TRACE_ID = re.compile(r"^[0-9a-f]{32}$")


def _http_error(status: int) -> httpx.HTTPStatusError:
    request = httpx.Request("GET", "http://x/y")
    return httpx.HTTPStatusError("boom", request=request, response=httpx.Response(status, request=request))


async def _failed_structured_error(case: str, mcp_grants):
    """Run one failing call of the given kind and return its `error` object."""
    if case == "tool_error":
        result = await call("brain_get_note", {"path": "missing"})
    elif case == "permission_denied":
        mcp_grants.admin = False
        result = await call("brain_list_folders", {})
    elif case == "validation_error":
        result = await call("vikunja_get_tasks", {"project_id": "not-a-number"})
    elif case == "unknown_tool":
        result = await call("no_such_tool", {})
    else:
        side_effect = _http_error(503) if case == "upstream_error" else RuntimeError("secret-note")
        with patched_list_folders(AsyncMock(side_effect=side_effect)):
            result = await call("brain_list_folders", {})
    assert result.isError
    assert result.structuredContent is not None
    return result.structuredContent["error"]


@pytest.mark.parametrize(
    ("case", "code"),
    [
        ("tool_error", "not_found"),
        ("permission_denied", "permission_denied"),
        ("validation_error", "validation_error"),
        ("unknown_tool", "unknown_tool"),
        ("upstream_error", "upstream_error"),
        ("internal_error", "internal_error"),
    ],
)
async def test_every_failed_result_carries_its_trace_id_in_details(sink, vault, mcp_grants, case, code):
    error = await _failed_structured_error(case, mcp_grants)

    [rec] = sink.calls
    assert error["code"] == code
    assert TRACE_ID.match(error["details"]["trace_id"])
    assert error["details"]["trace_id"] == rec.trace_id


async def test_upstream_failure_keeps_its_http_status_next_to_the_trace_id(sink, vault):
    with patched_list_folders(AsyncMock(side_effect=_http_error(503))):
        result = await call("brain_list_folders", {})

    assert result.structuredContent is not None
    assert result.structuredContent["error"]["details"]["status"] == 503


async def test_raised_failure_keeps_the_message_the_agent_saw_before(sink):
    result = await call("vikunja_get_tasks", {"project_id": "not-a-number"})

    assert "project_id" in result.structuredContent["error"]["message"]
    assert result.content[0].text == result.structuredContent["error"]["message"]


async def test_json_text_of_a_failed_result_matches_its_structured_content(sink, vault):
    result = await call("brain_get_note", {"path": "missing"})

    assert json.loads(result.content[0].text) == result.structuredContent


async def test_successful_result_carries_its_trace_id_in_meta(sink, vault):
    result = await call("brain_list_folders", {})

    [rec] = sink.calls
    assert not result.isError
    assert result.meta is not None
    assert result.meta["trace_id"] == rec.trace_id
    assert TRACE_ID.match(rec.trace_id)


async def test_each_call_gets_its_own_trace_id(sink, vault):
    await call("brain_list_folders", {})
    await call("brain_list_folders", {})

    first, second = sink.calls
    assert first.trace_id != second.trace_id


# ── Langfuse sink ────────────────────────────────────────────────────────────


@pytest.fixture(scope="module")
def langfuse_spans():
    """A real Langfuse client whose spans land in memory: no account, no network."""
    exporter = InMemorySpanExporter()
    client = Langfuse(
        public_key="pk-lf-cockpit-tests",
        secret_key="sk-lf-cockpit-tests",
        base_url="http://127.0.0.1:9",
        span_exporter=exporter,
    )
    yield client, exporter
    client.shutdown()


@pytest.fixture
def langfuse_sink(langfuse_spans):
    client, exporter = langfuse_spans
    exporter.clear()
    previous = telemetry.set_sink(telemetry.LangfuseSink(client))

    def finished():
        client.flush()
        return exporter.get_finished_spans()

    yield finished
    telemetry.set_sink(previous)


async def test_langfuse_sink_sends_one_trace_per_call_with_the_log_line_fields(langfuse_sink, vault, mcp_grants):
    result = await call("brain_get_note", {"path": "private-folder/secret-note"})

    [span] = langfuse_sink()
    attrs = dict(span.attributes or {})
    assert format(span.context.trace_id, "032x") == result.structuredContent["error"]["details"]["trace_id"]
    assert span.name == "brain_get_note"
    assert attrs["langfuse.trace.name"] == "brain_get_note"
    assert attrs["user.id"] == str(mcp_grants.user_id)
    assert attrs["langfuse.observation.type"] == "tool"
    assert attrs["langfuse.observation.level"] == "ERROR"
    assert attrs["langfuse.observation.metadata.outcome"] == "tool_error"
    assert attrs["langfuse.observation.metadata.error_code"] == "not_found"
    assert "mcp" in attrs["langfuse.trace.tags"]


async def test_langfuse_trace_holds_no_arguments_and_no_result_content(langfuse_sink, vault):
    (vault / "private-folder").mkdir()
    (vault / "private-folder" / "secret-note.md").write_text("---\ntype: note\n---\nmy-diary-body\n")

    result = await call("brain_get_note", {"path": "private-folder/secret-note"})

    assert not result.isError
    [span] = langfuse_sink()
    attrs = json.dumps({k: str(v) for k, v in (span.attributes or {}).items()})
    assert "secret-note" not in attrs and "my-diary-body" not in attrs
    assert not any(k.endswith((".input", ".output")) for k in (span.attributes or {}))


async def test_langfuse_span_lasts_as_long_as_the_call(langfuse_sink, vault):
    async def slow(*args, **kwargs):
        await asyncio.sleep(0.05)
        return {"folders": []}

    with patched_list_folders(slow):
        await call("brain_list_folders", {})

    [span] = langfuse_sink()
    assert span.end_time is not None and span.start_time is not None
    assert (span.end_time - span.start_time) / 1e6 >= 45


@pytest.mark.parametrize(("outcome", "level"), [("ok", "DEFAULT"), ("partial", "WARNING"), ("tool_error", "ERROR")])
def test_langfuse_level_follows_the_outcome(langfuse_sink, outcome, level):
    telemetry.get_sink().record(make_record(outcome=outcome))

    [span] = langfuse_sink()
    assert (span.attributes or {}).get("langfuse.observation.level", "DEFAULT") == level


class ExplodingLangfuse:
    def start_observation(self, **kwargs):
        raise RuntimeError("langfuse down")


async def test_langfuse_error_leaves_the_result_and_the_log_line(caplog, vault):
    caplog.set_level(logging.INFO, logger="src.services.mcp.telemetry")
    previous = telemetry.set_sink(
        telemetry.FanOutSink([telemetry.LogLineSink(), telemetry.LangfuseSink(ExplodingLangfuse())])
    )
    try:
        result = await call("brain_list_folders", {})
    finally:
        telemetry.set_sink(previous)

    assert not result.isError
    assert [r for r in caplog.records if r.getMessage().startswith("mcp_tool_call ")]


def test_without_keys_tracing_is_off_and_only_the_log_line_is_written():
    sink = telemetry.build_sink(public_key="", secret_key="", host="")

    assert isinstance(sink, telemetry.LogLineSink)


def test_with_keys_build_sink_fans_out_to_the_log_line_and_langfuse():
    with patch.object(telemetry, "Langfuse", MagicMock()) as langfuse:
        sink = telemetry.build_sink(public_key="pk-lf-keys", secret_key="sk-lf-keys", host="http://h")

    assert isinstance(sink, telemetry.FanOutSink)
    langfuse.assert_called_once_with(public_key="pk-lf-keys", secret_key="sk-lf-keys", base_url="http://h")


class HangingExporter(SpanExporter):
    """An exporter whose export blocks until released, like a Langfuse that never answers."""

    def __init__(self) -> None:
        self.exporting = threading.Event()
        self.release = threading.Event()

    def export(self, spans):
        self.exporting.set()
        self.release.wait(5)
        return SpanExportResult.SUCCESS

    def shutdown(self) -> None:
        self.release.set()


async def test_hanging_langfuse_does_not_slow_the_call(vault):
    exporter = HangingExporter()
    client = Langfuse(
        public_key="pk-lf-hanging",
        secret_key="sk-lf-hanging",
        base_url="http://127.0.0.1:9",
        span_exporter=exporter,
        flush_at=1,
    )
    previous = telemetry.set_sink(telemetry.LangfuseSink(client))
    try:
        started = time.perf_counter()
        result = await call("brain_list_folders", {})
        elapsed = time.perf_counter() - started
        exported = exporter.exporting.wait(2)
    finally:
        telemetry.set_sink(previous)
        exporter.release.set()
        client.shutdown()

    assert not result.isError
    assert exported, "the span was never exported, so the test proves nothing"
    assert elapsed < 1.0


async def test_api_request_spans_stay_out_of_langfuse_and_tool_spans_out_of_tempo(langfuse_sink):
    from httpx import ASGITransport, AsyncClient

    from src.core import tracing
    from src.main import app

    tempo = InMemorySpanExporter()
    tracing.configure(exporters=[tempo])
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            await c.get("/")
        telemetry.get_sink().record(make_record(tool="probe_tool"))
        tracing._provider.force_flush()

        assert {s.name for s in tempo.get_finished_spans()} == {"GET /"}
        assert [s.name for s in langfuse_sink()] == ["probe_tool"]
    finally:
        tracing.shutdown()
