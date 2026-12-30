"""Request context middleware: a request ID for every request, one request log line and logged unhandled errors."""

import json
import logging
import time

from opentelemetry import trace
from opentelemetry.context import Context
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from src.core import metrics, tracing
from src.core.logging import current_request_id

REQUEST_ID_HEADER = "X-Request-ID"

logger = logging.getLogger(__name__)

# Not the global propagator: that one is empty on purpose, so outgoing calls carry no trace context.
_TRACE_CONTEXT = TraceContextTextMapPropagator()

_GENERIC_ERROR = json.dumps({"detail": "Internal Server Error"}).encode()


class RequestContextMiddleware:
    """Runs each HTTP request inside a span, whose trace ID is the request ID.

    Every log line written while the request runs carries that ID (see `core.logging`), concurrent requests keep their
    own, and the response returns it in `X-Request-ID`. The request line holds only an allowlist of fields: method,
    route template, status and duration, never the path, query, headers or bodies. An unhandled error is logged once
    with its stack trace and answered with a generic 500.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Serve an HTTP request in a span; pass every other scope (lifespan, websocket) through."""
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        started = time.perf_counter()
        status = 500
        response_started = False
        failed = False
        with tracing.tracer().start_as_current_span(
            tracing.REQUEST_SPAN,
            context=_incoming_context(scope),
            kind=trace.SpanKind.SERVER,
            record_exception=False,
        ):
            request_id = current_request_id() or ""

            async def send_with_id(message: Message) -> None:
                nonlocal status, response_started
                if message["type"] == "http.response.start":
                    response_started = True
                    status = message["status"]
                    message = {**message, "headers": [*message.get("headers", []), _id_header(request_id)]}
                await send(message)

            try:
                await self.app(scope, receive, send_with_id)
            except Exception:
                failed = True
                logger.exception("Unhandled error")
                if response_started:
                    raise
                await _send_generic_error(send_with_id)
            finally:
                duration_s = time.perf_counter() - started
                route = _route_template(scope)
                metrics.record_request(scope["method"], route, status, duration_s)
                tracing.finish_request_span(trace.get_current_span(), scope["method"], route, status, failed)
                logger.info(
                    "request",
                    extra={
                        "method": scope["method"],
                        "route": route,
                        "status": status,
                        "duration_ms": round(duration_s * 1000, 1),
                    },
                )


def _incoming_context(scope: Scope) -> Context | None:
    """The browser's trace, when the request carries a valid `traceparent`; otherwise None, a new trace."""
    carrier = {key.decode("latin-1"): value.decode("latin-1") for key, value in scope.get("headers", [])}
    context = _TRACE_CONTEXT.extract(carrier)
    return context if trace.get_current_span(context).get_span_context().is_valid else None


def _id_header(request_id: str) -> tuple[bytes, bytes]:
    """The request ID as a raw ASGI header (lowercase name, bytes)."""
    return REQUEST_ID_HEADER.lower().encode(), request_id.encode()


def _route_template(scope: Scope) -> str:
    """The matched route's path template, like `/api/v1/users/{user_id}`; never the raw path, which holds IDs."""
    route = scope.get("route")
    path = getattr(route, "path", None)
    if isinstance(path, str):
        return path
    return scope.get("root_path") or "unmatched"


async def _send_generic_error(send: Send) -> None:
    """Start and finish a 500 response with the generic body."""
    await send(
        {
            "type": "http.response.start",
            "status": 500,
            "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(_GENERIC_ERROR)).encode())],
        }
    )
    await send({"type": "http.response.body", "body": _GENERIC_ERROR})
