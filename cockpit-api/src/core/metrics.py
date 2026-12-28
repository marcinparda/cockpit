"""Request metrics pushed to Alloy over OTLP (docs/deployment/OBSERVABILITY.md).

The API exposes no metrics endpoint. Measurements are aggregated in memory (so memory stays bounded) and a background
thread exports them every `export_interval_s`; a slow or unreachable endpoint never blocks a request. With no endpoint
configured nothing is created and `record_request` does nothing.
"""

import logging
from collections.abc import Sequence

from opentelemetry.exporter.otlp.proto.http.metric_exporter import OTLPMetricExporter
from opentelemetry.metrics import Counter, Histogram
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import MetricReader, PeriodicExportingMetricReader
from opentelemetry.sdk.resources import Resource
from opentelemetry.util.types import Attributes

logger = logging.getLogger(__name__)

_EXPORT_TIMEOUT_S = 2.0

_provider: MeterProvider | None = None
_requests: Counter | None = None
_duration: Histogram | None = None


def configure(
    endpoint: str = "", export_interval_s: float = 15.0, readers: Sequence[MetricReader] | None = None
) -> bool:
    """Start recording. Returns False (and records nothing) when there is no endpoint and no reader."""
    global _provider, _requests, _duration
    shutdown()
    metric_readers = list(readers or [])
    if endpoint:
        exporter = OTLPMetricExporter(endpoint=endpoint.rstrip("/") + "/v1/metrics", timeout=_EXPORT_TIMEOUT_S)
        metric_readers.append(
            PeriodicExportingMetricReader(
                exporter,
                export_interval_millis=int(export_interval_s * 1000),
                export_timeout_millis=int(_EXPORT_TIMEOUT_S * 1000),
            )
        )
    if not metric_readers:
        return False
    _provider = MeterProvider(metric_readers=metric_readers, resource=Resource.create({"service.name": "cockpit-api"}))
    meter = _provider.get_meter("cockpit-api")
    _requests = meter.create_counter("http.server.requests", unit="{request}", description="HTTP requests served")
    _duration = meter.create_histogram("http.server.request.duration", unit="s", description="HTTP request duration")
    return True


def shutdown() -> None:
    """Stop exporting and forget the instruments."""
    global _provider, _requests, _duration
    provider, _provider, _requests, _duration = _provider, None, None, None
    if provider is not None:
        try:
            provider.shutdown()
        except Exception:
            logger.warning("Metrics shutdown failed", exc_info=True)


def record_request(method: str, route: str, status: int, duration_s: float) -> None:
    """Count one request and record its duration. `route` is a template, never a raw path."""
    if _requests is None or _duration is None:
        return
    attributes: Attributes = {"http.request.method": method, "http.route": route, "http.response.status_code": status}
    _requests.add(1, attributes)
    _duration.record(duration_s, attributes)
