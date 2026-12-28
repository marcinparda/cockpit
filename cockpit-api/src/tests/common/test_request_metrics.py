"""The API's HTTP boundary: a request to the app, observed through the metrics it records in an in-memory exporter."""

import asyncio
import time
from collections.abc import Iterator

import pytest
from fastapi import APIRouter
from httpx import ASGITransport, AsyncClient
from opentelemetry.sdk.metrics.export import InMemoryMetricReader

from src.core import metrics


@pytest.fixture
def reader() -> Iterator[InMemoryMetricReader]:
    reader = InMemoryMetricReader()
    metrics.configure(readers=[reader])
    yield reader
    metrics.shutdown()


@pytest.fixture
async def client(reader):
    from src.main import app

    router = APIRouter()

    @router.get("/probe/metrics/{item_id}")
    async def ok(item_id: str) -> dict[str, str]:
        return {"item": item_id}

    @router.get("/probe/metrics-boom")
    async def boom() -> None:
        raise RuntimeError("boom")

    before = list(app.router.routes)
    app.include_router(router)
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        yield c
    app.router.routes[:] = before


def points(reader: InMemoryMetricReader, name: str) -> list:
    data = reader.get_metrics_data()
    found: list = []
    for resource in data.resource_metrics if data else []:
        for scope in resource.scope_metrics:
            for metric in scope.metrics:
                if metric.name == name:
                    found.extend(metric.data.data_points)
    return found


async def test_requests_are_counted_per_route_template_method_and_status(client, reader):
    await client.get("/probe/metrics/1")
    await client.get("/probe/metrics/2")
    await client.get("/probe/metrics-boom")

    counts = {
        (
            p.attributes["http.route"],
            p.attributes["http.request.method"],
            p.attributes["http.response.status_code"],
        ): p.value
        for p in points(reader, "http.server.requests")
    }
    assert counts[("/probe/metrics/{item_id}", "GET", 200)] == 2
    assert counts[("/probe/metrics-boom", "GET", 500)] == 1


async def test_duration_is_recorded_in_seconds_per_route(client, reader):
    await client.get("/probe/metrics/1")

    durations = [
        p
        for p in points(reader, "http.server.request.duration")
        if p.attributes["http.route"] == "/probe/metrics/{item_id}"
    ]
    assert len(durations) == 1 and durations[0].count == 1 and 0 <= durations[0].sum < 5


async def test_unknown_paths_add_no_new_series_per_path(client, reader):
    for path in ("/nope/1", "/nope/2", "/other/secret-id-123"):
        await client.get(path)

    routes = {p.attributes["http.route"] for p in points(reader, "http.server.requests")}
    assert routes == {"unmatched"}
    assert len(points(reader, "http.server.requests")) == 1


async def test_nothing_is_exported_without_an_endpoint():
    metrics.shutdown()
    assert metrics.configure(endpoint="") is False
    metrics.record_request("GET", "/x", 200, 0.01)  # does not raise


async def test_an_unreachable_endpoint_does_not_delay_requests():
    metrics.configure(endpoint="http://127.0.0.1:9", export_interval_s=0.05)
    from src.main import app

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            started = time.perf_counter()
            for _ in range(5):
                response = await c.get("/")
                assert response.status_code == 200
            await asyncio.sleep(0.2)  # exports fail in the background while requests keep working
            assert time.perf_counter() - started < 1.5
    finally:
        metrics.shutdown()
