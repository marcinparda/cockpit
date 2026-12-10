"""Telemetry for MCP tool calls: one record per call, written through a replaceable sink port.

`TelemetryFastMCP.call_tool` is the one point every MCP tool passes through, so a new tool is covered without opting in.
A record holds the tool name, OAuth client, user id, duration, outcome and, for failures, the error code, HTTP status
and a masked message. It never holds tool arguments or result content.
"""

import json
import logging
import re
import time
from collections.abc import Sequence
from dataclasses import asdict, dataclass
from typing import Any, Literal, Protocol

import httpx
from mcp.server.fastmcp import FastMCP
from mcp.server.fastmcp.exceptions import ToolError
from mcp.types import CallToolResult, ContentBlock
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


class TelemetryFastMCP(FastMCP):
    """FastMCP whose every tool call is recorded through the telemetry sink."""

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> Sequence[ContentBlock] | dict[str, Any]:
        """Run the tool, then record one call; the sink can never change the result or raise."""
        started = time.perf_counter()
        failure: _Failure | None = None
        try:
            result = await super().call_tool(name, arguments)
        except BaseException as exc:  # cancellation is recorded too: one line per call
            failure = _failure_of_exception(exc)
            raise
        else:
            failure = _failure_of_result(result)
            return result
        finally:
            self._record(name, started, failure)

    def _record(self, name: str, started: float, failure: _Failure | None) -> None:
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
                    error_code=failure.code if failure else None,
                    http_status=failure.http_status if failure else None,
                    error_message=mask(failure.message) if failure and failure.message else None,
                )
            )
        except Exception:
            logger.exception("Recording MCP tool call %s failed", name)
