"""Structured logs and the request identifier.

Every service has the same file on purpose (the services share no code). One JSON object per line on stdout, each
carrying `request_id` while a request, or a message caused by one, is being handled. The request line holds method,
route template, status and duration only: never a body, a query value or a header, so no login token reaches a log.
"""

import json
import logging
import re
import sys
import time
import uuid
from contextvars import ContextVar

from starlette.types import ASGIApp, Message, Receive, Scope, Send

REQUEST_ID_HEADER = "X-Request-ID"

# The request this code is working for: set by the middleware, or by a consumer for the message it handles.
current_request_id: ContextVar[str | None] = ContextVar("current_request_id", default=None)

# A last line of defence: whatever slips into a message, a bearer value or a demo login token is masked.
_SECRET = re.compile(
    r"(?i)(bearer\s+)\S+|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.\d+\.[0-9a-f]{64}\b"
)
_RESERVED = set(logging.LogRecord("", 0, "", 0, "", None, None).__dict__) | {"message", "asctime"}


def _mask(text: str) -> str:
    return _SECRET.sub(lambda match: (match.group(1) or "") + "[redacted]", text)


class JsonFormatter(logging.Formatter):
    def __init__(self, service: str) -> None:
        super().__init__()
        self._service = service

    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, object] = {
            "time": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "service": self._service,
            "logger": record.name,
            "message": _mask(record.getMessage()),
            "request_id": current_request_id.get(),
        }
        for key, value in record.__dict__.items():
            if key not in _RESERVED:
                line[key] = _mask(value) if isinstance(value, str) else value
        if record.exc_info:
            line["exception"] = _mask(self.formatException(record.exc_info))
        return json.dumps(line, default=str)


def configure_logging(service: str) -> None:
    """Send every log line, uvicorn's too, to stdout as JSON. Uvicorn's access log is off: it writes the raw URL."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter(service))
    logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        logging.getLogger(name).handlers.clear()
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.access").disabled = True
    logging.getLogger("aiormq").setLevel(logging.WARNING)
    logging.getLogger("aio_pika").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)


class RequestContextMiddleware:
    """Run each HTTP request under a request identifier and log one line for it. The gateway makes the identifier
    (`mint=True`: a client can't choose what lands in the logs); the other services take the gateway's."""

    def __init__(self, app: ASGIApp, *, mint: bool = False) -> None:
        self.app = app
        self.mint = mint
        self.logger = logging.getLogger("request")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming_id = next(
            (value.decode() for key, value in scope["headers"] if key.decode().lower() == REQUEST_ID_HEADER.lower()),
            None,
        )
        request_id = uuid.uuid4().hex if self.mint or not incoming_id else incoming_id[:64]
        token = current_request_id.set(request_id)
        started = time.perf_counter()
        status_code = 500

        async def send_with_id(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                message.setdefault("headers", []).append((REQUEST_ID_HEADER.lower().encode(), request_id.encode()))
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            route = scope.get("route")
            self.logger.info(
                "Handled request",
                extra={
                    "method": scope["method"],
                    "route": getattr(route, "path", None) or "unmatched",
                    "status": status_code,
                    "duration_ms": round((time.perf_counter() - started) * 1000),
                },
            )
            current_request_id.reset(token)
