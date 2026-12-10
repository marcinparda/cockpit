"""Telemetry for MCP tool calls: one record per call, written through a replaceable sink port.

`TelemetryFastMCP.call_tool` is the one point every MCP tool passes through, so a new tool is covered without opting in.
A record holds the tool name, OAuth client, user id, duration, outcome, the call's trace ID and, for failures, the error
code, HTTP status and a masked message. It never holds tool arguments or result content.

Every call gets a server-made trace ID. A failed result carries it in `error.details.trace_id`, a successful one in
`_meta.trace_id`, so a client's transcript can be linked to the call's Langfuse trace.
"""

import json
import logging
import re
import time
import uuid
from collections.abc import Iterable
from dataclasses import asdict, dataclass
from typing import Any, Literal, Protocol

import httpx
from langfuse import Langfuse, propagate_attributes
from langfuse.types import SpanLevel, TraceContext
from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.types import CallToolResult, ContentBlock, TextContent
from pydantic import ValidationError

from src.services.mcp import permissions

logger = logging.getLogger(__name__)

Outcome = Literal["ok", "partial", "tool_error", "validation_error"]

_MASKS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}"), r"\1 [token]"),
    (re.compile(r"\b(?:sk|pk|ghp|gho|ghs|xox[a-z]|lf)[-_][A-Za-z0-9_-]{8,}"), "[token]"),
    (re.compile(r"\beyJ[\w-]+\.[\w-]+\.[\w-]+"), "[token]"),
    (re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"), "[email]"),
    (re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b"), "[iban]"),
    (re.compile(r"\b(?:\d[ -]?){13,19}\b"), "[card]"),
    (re.compile(r"(?<![\w.])\+?\d(?:[ .()-]?\d){7,13}(?!\w)"), "[phone]"),
]


def mask(text: str) -> str:
    """Replace emails, phone numbers, IBANs, card numbers and bearer/API tokens with placeholders."""
    for pattern, replacement in _MASKS:
        text = pattern.sub(replacement, text)
    return text


@dataclass(frozen=True)
class ToolCallRecord:
    """A finished MCP tool call. Carries no arguments and no result content."""

    tool: str
    client_id: str | None
    client_name: str | None
    user_id: str | None
    duration_ms: float
    outcome: Outcome
    trace_id: str
    error_code: str | None = None
    http_status: int | None = None
    error_message: str | None = None


class TelemetrySink(Protocol):
    """Where finished tool calls go. Tests replace it with a recording fake."""

    def record(self, call: ToolCallRecord) -> None: ...


class LogLineSink:
    """Writes one structured JSON log line per call to the API container's stdout."""

    def record(self, call: ToolCallRecord) -> None:
        """Log the call as `mcp_tool_call {json}`."""
        logger.info("mcp_tool_call %s", json.dumps(asdict(call), ensure_ascii=False))


class LangfuseObservation(Protocol):
    """The part of a Langfuse observation the sink uses."""

    def end(self, *, end_time: int | None = None) -> object: ...


class LangfuseClient(Protocol):
    """The part of the Langfuse client the sink uses. Tests pass a real client with an in-memory exporter, or a fake."""

    def start_observation(
        self,
        *,
        trace_context: TraceContext | None = None,
        name: str,
        as_type: Literal["tool"],
        metadata: Any | None = None,  # Any: mirrors the Langfuse SDK's own signature
        level: SpanLevel | None = None,
        status_message: str | None = None,
    ) -> LangfuseObservation: ...


_LEVELS: dict[Outcome, SpanLevel | None] = {
    "ok": None,
    "partial": "WARNING",
    "tool_error": "ERROR",
    "validation_error": "ERROR",
}


class LangfuseSink:
    """Sends one Langfuse trace per call: a `tool` observation on the call's trace ID, with the log line's fields.

    The SDK exports in a background thread, so recording never waits on the network. The observation starts when the
    call is recorded and lasts the call's duration, so Langfuse shows the real latency.
    """

    def __init__(self, client: LangfuseClient) -> None:
        self._client = client

    def record(self, call: ToolCallRecord) -> None:
        """Start and end the call's observation, with the record's fields as metadata and no input or output."""
        metadata = {k: v for k, v in asdict(call).items() if v is not None and k != "trace_id"}
        client = {k: v for k, v in {"client_id": call.client_id, "client_name": call.client_name}.items() if v}
        started_ns = time.time_ns()
        with propagate_attributes(user_id=call.user_id, trace_name=call.tool, tags=["mcp"], metadata=client):
            observation = self._client.start_observation(
                trace_context={"trace_id": call.trace_id},
                name=call.tool,
                as_type="tool",
                metadata=metadata,
                level=_LEVELS[call.outcome],
                status_message=call.error_message or call.error_code,
            )
        observation.end(end_time=started_ns + int(call.duration_ms * 1_000_000))


class FanOutSink:
    """Writes each call to several sinks; one failing sink doesn't stop the others."""

    def __init__(self, sinks: Iterable[TelemetrySink]) -> None:
        self._sinks = list(sinks)

    def record(self, call: ToolCallRecord) -> None:
        """Record the call in every sink, logging and swallowing each sink's error."""
        for sink in self._sinks:
            try:
                sink.record(call)
            except Exception:
                logger.exception("Telemetry sink %s failed for MCP tool call %s", type(sink).__name__, call.tool)


def build_sink(public_key: str, secret_key: str, host: str) -> TelemetrySink:
    """The log line alone without Langfuse keys; otherwise the log line plus a Langfuse trace per call."""
    if not (public_key and secret_key):
        return LogLineSink()
    try:
        client = Langfuse(public_key=public_key, secret_key=secret_key, base_url=host or None)
    except Exception:
        logger.exception("Langfuse client could not start; MCP tool calls are logged but not traced")
        return LogLineSink()
    return FanOutSink([LogLineSink(), LangfuseSink(client)])


_sink: TelemetrySink = LogLineSink()


def get_sink() -> TelemetrySink:
    """The sink finished calls are written to."""
    return _sink


def set_sink(sink: TelemetrySink) -> TelemetrySink:
    """Swap the sink and return the previous one."""
    global _sink
    previous, _sink = _sink, sink
    return previous


def _validation_message(exc: ValidationError) -> str:
    """Which arguments failed and why, from locations and error types only, so no argument value leaks."""
    return "; ".join(f"{'.'.join(str(p) for p in err['loc'])}: {err['type']}" for err in exc.errors())


@dataclass(frozen=True)
class _Failure:
    """How a call failed: outcome, error code, optional masked-before-recording message and HTTP status."""

    outcome: Outcome
    code: str
    message: str | None = None
    http_status: int | None = None


def _failure_of_exception(exc: BaseException) -> _Failure:
    """Classify a raised exception. Messages carry only the HTTP status or the exception class, never its text, which may echo arguments."""
    if not isinstance(exc, Exception):
        return _Failure("tool_error", "cancelled", type(exc).__name__)
    cause = exc.__cause__ if isinstance(exc, ToolError) else exc
    if isinstance(cause, ValidationError):
        return _Failure("validation_error", "validation_error", _validation_message(cause))
    if isinstance(cause, httpx.HTTPStatusError):
        return _Failure(
            "tool_error", "upstream_error", f"HTTP {cause.response.status_code}", cause.response.status_code
        )
    if isinstance(exc, ToolError) and cause is None:
        return _Failure("tool_error", "unknown_tool", "Unknown tool")
    return _Failure("tool_error", "internal_error", type(cause or exc).__name__)


def _failure_of_result(result: object) -> _Failure | None:
    """The failure a returned result describes, or None for a success."""
    if not isinstance(result, CallToolResult):
        return None
    if not result.isError:
        if (result.structuredContent or {}).get("failed_projects"):
            return _Failure("partial", "partial_result")
        return None
    error = (result.structuredContent or {}).get("error")
    if not isinstance(error, dict):
        return _Failure("tool_error", "tool_error")
    details = error.get("details")
    status = details.get("status") if isinstance(details, dict) else None
    return _Failure(
        "tool_error",
        str(error.get("code") or "tool_error"),
        error.get("message") if isinstance(error.get("message"), str) else None,
        status if isinstance(status, int) else None,
    )


def _error_result(failure: _Failure, message: str) -> CallToolResult:
    """The `isError` result for a raised exception, in the `{"error": {code, message, details}}` shape."""
    details: dict[str, object] = {"status": failure.http_status} if failure.http_status is not None else {}
    return CallToolResult(
        content=[TextContent(type="text", text=message)],
        structuredContent={"error": {"code": failure.code, "message": message, "details": details}},
        isError=True,
    )


def _as_call_tool_result(result: object) -> CallToolResult:
    """Normalise what FastMCP returns (a result, content plus structured output, a dict or content) to one result."""
    if isinstance(result, CallToolResult):
        return result
    if isinstance(result, tuple) and len(result) == 2:
        content, structured = result
        return CallToolResult(content=list(content), structuredContent=structured, isError=False)
    if isinstance(result, dict):
        text = json.dumps(result, indent=2)
        return CallToolResult(content=[TextContent(type="text", text=text)], structuredContent=result, isError=False)
    return CallToolResult(content=list(result), isError=False)  # type: ignore[call-overload]  # a sequence of content blocks


def _is_json_of(text: str, value: object) -> bool:
    """Whether a text block is the JSON of the given value, as brain tools write it."""
    try:
        return bool(json.loads(text) == value)
    except ValueError:
        return False


def _with_trace_id(result: CallToolResult, trace_id: str) -> CallToolResult:
    """Put the trace ID in `error.details.trace_id` of a failed result, or in `_meta.trace_id` of a successful one."""
    if not result.isError:
        return result.model_copy(update={"meta": {**(result.meta or {}), "trace_id": trace_id}})
    structured = result.structuredContent or {}
    error = structured.get("error")
    if not isinstance(error, dict):
        text = " ".join(block.text for block in result.content if isinstance(block, TextContent))
        error = {"code": "tool_error", "message": text, "details": {}}
    details = error.get("details")
    error = {**error, "details": {**(details if isinstance(details, dict) else {}), "trace_id": trace_id}}
    new_structured = {**structured, "error": error}
    text = json.dumps(new_structured, separators=(",", ":"), ensure_ascii=False, default=str)
    content: list[ContentBlock] = [
        TextContent(type="text", text=text) if isinstance(b, TextContent) and _is_json_of(b.text, structured) else b
        for b in result.content
    ]
    return result.model_copy(update={"structuredContent": new_structured, "content": content})


class TelemetryFastMCP(FastMCP):
    """FastMCP whose every tool call is recorded through the telemetry sink and carries its trace ID."""

    async def call_tool(  # type: ignore[override]  # FastMCP's annotation omits CallToolResult, which its handler accepts
        self, name: str, arguments: dict[str, Any]
    ) -> CallToolResult:
        """Run the tool, turn a raised tool failure into an error result, record one call and stamp the trace ID on it.

        The sink can never change the result or raise. Anything else raised (cancellation) is recorded, then re-raised.
        """
        started = time.perf_counter()
        trace_id = uuid.uuid4().hex
        failure: _Failure | None = None
        try:
            result = _as_call_tool_result(await super().call_tool(name, arguments))
        except ToolError as exc:  # FastMCP wraps every tool failure, validation and unknown tools in ToolError
            failure = _failure_of_exception(exc)
            result = _error_result(failure, str(exc))
        except BaseException as exc:
            failure = _failure_of_exception(exc)
            raise
        else:
            failure = _failure_of_result(result)
        finally:
            self._record(name, started, failure, trace_id)
        return _with_trace_id(result, trace_id)

    def _record(self, name: str, started: float, failure: _Failure | None, trace_id: str) -> None:
        """Build the record from the request scope and hand it to the sink, swallowing any error."""
        try:
            client = permissions.current_oauth_client() or {}
            user_id = permissions.current_user_id()
            get_sink().record(
                ToolCallRecord(
                    tool=name,
                    client_id=client.get("id"),
                    client_name=client.get("name"),
                    user_id=str(user_id) if user_id else None,
                    duration_ms=round((time.perf_counter() - started) * 1000, 1),
                    outcome=failure.outcome if failure else "ok",
                    trace_id=trace_id,
                    error_code=failure.code if failure else None,
                    http_status=failure.http_status if failure else None,
                    error_message=mask(failure.message) if failure and failure.message else None,
                )
            )
        except Exception:
            logger.exception("Recording MCP tool call %s failed", name)
