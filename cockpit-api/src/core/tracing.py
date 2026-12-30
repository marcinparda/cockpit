"""API traces pushed to Alloy over OTLP, from there to Tempo (docs/deployment/OBSERVABILITY.md).

Every HTTP request is one trace; its ID is the request ID in the logs. Child spans come from the database, Redis and
outgoing HTTP client instrumentation. The provider is private: it is never set as OpenTelemetry's global one, so
Langfuse (whose SDK is built on OpenTelemetry) neither exports these spans nor shares its spans with Tempo.

What leaves the process is an allowlist (`SanitizingExporter`): a span keeps only the attributes named in `_ALLOWED`,
none of its events (they hold exception messages) and no status text. SQL statements, query strings, URLs, Redis
commands with their keys, headers and bodies never reach an exporter. Export is asynchronous, bounded (a queue of
`_MAX_QUEUE` spans, spans beyond it are dropped) and with a short timeout; with no endpoint nothing is exported.
"""

import logging
from collections.abc import Iterable, Sequence

from opentelemetry import context as otel_context
from opentelemetry import propagate, trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.instrumentor import BaseInstrumentor
from opentelemetry.propagators.composite import CompositePropagator
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import ReadableSpan, Span, TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor, SpanExporter, SpanExportResult
from opentelemetry.sdk.trace.sampling import Decision, Sampler, SamplingResult
from opentelemetry.trace import SpanKind, Status, StatusCode, Tracer
from opentelemetry.trace.span import TraceState
from opentelemetry.util.types import Attributes

logger = logging.getLogger(__name__)

REQUEST_SPAN = "request"

_EXPORT_TIMEOUT_S = 2.0
_MAX_QUEUE = 512
_SCHEDULE_DELAY_S = 5.0

# Attributes that may leave the process. Statements, URLs, users and arguments are not here on purpose.
_ALLOWED = frozenset(
    {
        "http.request.method",
        "http.method",
        "http.route",
        "http.response.status_code",
        "http.status_code",
        "server.address",
        "server.port",
        "net.peer.name",
        "net.peer.port",
        "db.system",
        "db.system.name",
        "db.name",
        "db.operation",
        "db.operation.name",
        "db.sql.table",
        "db.redis.database_index",
        "error.type",
    }
)


class _RequestsOnly(Sampler):
    """Samples a trace only when it starts with a request span, so background work and the SDKs' own HTTP calls
    (Langfuse, this exporter's neighbours) make no traces of their own. A child follows its parent."""

    def should_sample(
        self,
        parent_context: otel_context.Context | None,
        trace_id: int,
        name: str,
        kind: SpanKind | None = None,
        attributes: Attributes = None,
        links: Sequence[trace.Link] | None = None,
        trace_state: TraceState | None = None,
    ) -> SamplingResult:
        parent = trace.get_current_span(parent_context).get_span_context()
        if parent.is_valid:
            sampled = parent.trace_flags.sampled
        else:
            sampled = name == REQUEST_SPAN
        return SamplingResult(Decision.RECORD_AND_SAMPLE if sampled else Decision.DROP, trace_state=trace_state)

    def get_description(self) -> str:
        return "RequestsOnly"


class SanitizingExporter(SpanExporter):
    """Passes spans to another exporter with only allowlisted attributes, no events and no status description."""

    def __init__(self, inner: SpanExporter) -> None:
        self._inner = inner

    def export(self, spans: Sequence[ReadableSpan]) -> SpanExportResult:
        return self._inner.export([_sanitized(span) for span in spans])

    def shutdown(self) -> None:
        self._inner.shutdown()

    def force_flush(self, timeout_millis: int = 30000) -> bool:
        return self._inner.force_flush(timeout_millis)


def _sanitized(span: ReadableSpan) -> ReadableSpan:
    """A copy of the span with only allowlisted attributes, no events or links and no status description."""
    status = span.status
    return ReadableSpan(
        name=span.name,
        context=span.context,
        parent=span.parent,
        resource=span.resource,
        attributes={k: v for k, v in (span.attributes or {}).items() if k in _ALLOWED},
        events=(),
        links=(),
        kind=span.kind,
        instrumentation_scope=span.instrumentation_scope,
        status=Status(status.status_code),
        start_time=span.start_time,
        end_time=span.end_time,
    )


_resource = Resource.create({"service.name": "cockpit-api"})
_provider: TracerProvider = TracerProvider(sampler=_RequestsOnly(), resource=_resource)
_tracer: Tracer = _provider.get_tracer("cockpit-api")
_instrumentors: list[BaseInstrumentor] = []


def tracer() -> Tracer:
    """The tracer for request spans. Without `configure` it still makes real trace IDs and exports nothing."""
    return _tracer


def configure(endpoint: str = "", exporters: Iterable[SpanExporter] = (), engine: object | None = None) -> bool:
    """Start exporting and instrument the database, Redis and outgoing HTTP. False when nothing exports.

    `endpoint` is Alloy's OTLP base URL; `exporters` are extra exporters (tests pass an in-memory one) and get the
    same sanitising. `engine` is the SQLAlchemy engine to trace (default: the app's).
    """
    global _provider, _tracer
    shutdown()
    inner = list(exporters)
    if endpoint:
        inner.append(OTLPSpanExporter(endpoint=endpoint.rstrip("/") + "/v1/traces", timeout=_EXPORT_TIMEOUT_S))
    if not inner:
        return False
    _provider = TracerProvider(sampler=_RequestsOnly(), resource=_resource)
    for exporter in inner:
        _provider.add_span_processor(
            BatchSpanProcessor(
                SanitizingExporter(exporter),
                max_queue_size=_MAX_QUEUE,
                schedule_delay_millis=int(_SCHEDULE_DELAY_S * 1000),
                export_timeout_millis=int(_EXPORT_TIMEOUT_S * 1000),
            )
        )
    _tracer = _provider.get_tracer("cockpit-api")
    _instrument(engine)
    return True


def flush() -> None:
    """Export what is queued now (tests and shutdown; requests never wait for it)."""
    _provider.force_flush()


def _instrument(engine: object | None) -> None:
    """Trace the database engine, Redis and outgoing httpx calls with the private provider.

    The global propagator is emptied so outgoing calls carry no `traceparent`: the trace ID stays inside the stack.
    """
    from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
    from opentelemetry.instrumentation.redis import RedisInstrumentor
    from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor

    if engine is None:
        from src.core.database import engine as app_engine

        engine = app_engine
    propagate.set_global_textmap(CompositePropagator([]))
    sync_engine = getattr(engine, "sync_engine", engine)
    sql = SQLAlchemyInstrumentor()
    sql.instrument(engine=sync_engine, tracer_provider=_provider, enable_commenter=False)
    redis = RedisInstrumentor()
    redis.instrument(tracer_provider=_provider)
    http = HTTPXClientInstrumentor()
    http.instrument(tracer_provider=_provider)
    _instrumentors.extend([sql, redis, http])


def shutdown() -> None:
    """Stop instrumenting, flush what is queued and fall back to the exporter-less provider."""
    global _provider, _tracer
    while _instrumentors:
        try:
            _instrumentors.pop().uninstrument()
        except Exception:
            logger.warning("Trace instrumentation could not be removed", exc_info=True)
    provider = _provider
    _provider = TracerProvider(sampler=_RequestsOnly(), resource=_resource)
    _tracer = _provider.get_tracer("cockpit-api")
    try:
        provider.shutdown()
    except Exception:
        logger.warning("Tracing shutdown failed", exc_info=True)


def finish_request_span(span: trace.Span, method: str, route: str, status: int, failed: bool) -> None:
    """Name the request span after its route template and mark a failed request (5xx or an unhandled error) as an error."""
    if not isinstance(span, Span) or not span.is_recording():
        return
    span.update_name(f"{method} {route}")
    span.set_attributes({"http.request.method": method, "http.route": route, "http.response.status_code": status})
    if failed or status >= 500:
        span.set_attribute("error.type", str(status))
        span.set_status(Status(StatusCode.ERROR))
