"""The API's HTTP boundary: a request to the app, observed through the spans an in-memory exporter receives."""

import contextlib
import time
from collections.abc import Iterator

import httpx
import pytest
from fakeredis.aioredis import FakeRedis
from fastapi import APIRouter
from httpx import ASGITransport, AsyncClient
from opentelemetry.sdk.trace import ReadableSpan
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from opentelemetry.trace import StatusCode
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from src.core import tracing

SECRET = "hunter2-secret-value"


@pytest.fixture
async def engine():
    engine = create_async_engine("sqlite+aiosqlite://")
    yield engine
    await engine.dispose()


@pytest.fixture
def exporter(engine) -> Iterator[InMemorySpanExporter]:
    exporter = InMemorySpanExporter()
    tracing.configure(exporters=[exporter], engine=engine)
    yield exporter
    tracing.shutdown()


@pytest.fixture
async def client(exporter, engine):
    from src.main import app

    router = APIRouter()

    @router.get("/probe/traces/{item_id}")
    async def ok(item_id: str, q: str = "") -> dict[str, str]:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT :v"), {"v": SECRET})
        await FakeRedis().get(f"secret-key-{SECRET}")
        # Nothing listens on port 9: the call fails, which is enough for its span.
        async with httpx.AsyncClient() as out:
            with contextlib.suppress(httpx.HTTPError):
                await out.get(f"http://127.0.0.1:9/path/{SECRET}?token={SECRET}", headers={"Authorization": SECRET})
        return {"item": item_id}

    @router.get("/probe/traces-boom")
    async def boom() -> None:
        raise RuntimeError(f"boom {SECRET}")

    before = list(app.router.routes)
    app.include_router(router)
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as c:
        yield c
    app.router.routes[:] = before


def spans(exporter: InMemorySpanExporter) -> list[ReadableSpan]:
    tracing.flush()
    return list(exporter.get_finished_spans())


async def test_a_request_is_one_trace_with_spans_for_database_redis_and_http(client, exporter):
    response = await client.get(f"/probe/traces/1?q={SECRET}", headers={"Authorization": f"Bearer {SECRET}"})

    finished = spans(exporter)
    assert len({s.context.trace_id for s in finished}) == 1
    systems = {s.attributes.get("db.system") or s.attributes.get("db.system.name") for s in finished}
    assert {"sqlite", "redis"} <= systems
    http_span = next(s for s in finished if s.parent is not None and s.attributes.get("db.system") is None)
    assert http_span.name == "GET"
    root = next(s for s in finished if s.parent is None)
    assert root.name == "GET /probe/traces/{item_id}"
    assert response.headers["X-Request-ID"] == format(root.context.trace_id, "032x")


async def test_a_failed_request_is_marked_as_an_error(client, exporter):
    response = await client.get("/probe/traces-boom")

    assert response.status_code == 500
    root = next(s for s in spans(exporter) if s.parent is None)
    assert root.status.status_code == StatusCode.ERROR
    assert root.attributes["http.response.status_code"] == 500


async def test_no_span_carries_sql_parameters_query_values_credentials_or_bodies(client, exporter):
    await client.get(f"/probe/traces/1?q={SECRET}", headers={"Authorization": f"Bearer {SECRET}", "Cookie": SECRET})
    await client.get("/probe/traces-boom")

    finished = spans(exporter)
    assert len(finished) > 3
    for span in finished:
        assert SECRET not in repr(dict(span.attributes))
        assert SECRET not in span.name
        assert not span.events
        assert not span.status.description


async def test_with_no_endpoint_nothing_is_exported_and_requests_succeed():
    from src.main import app

    assert tracing.configure("") is False
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        response = await c.get("/")
    assert response.status_code == 200
    assert len(response.headers["X-Request-ID"]) == 32


async def test_an_unreachable_endpoint_does_not_delay_requests():
    from src.main import app

    assert tracing.configure("http://127.0.0.1:9") is True
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            started = time.perf_counter()
            for _ in range(5):
                assert (await c.get("/")).status_code == 200
            assert time.perf_counter() - started < 1.0
        # The failing export happens on the background thread; it ends within its timeout and loses the spans.
        started = time.perf_counter()
        tracing.flush()
        assert time.perf_counter() - started < 5.0
    finally:
        tracing.shutdown()


async def test_request_bodies_stay_out_of_spans(client, exporter):
    from src.main import app

    router = APIRouter()

    @router.post("/probe/traces-body")
    async def body(payload: dict[str, str]) -> dict[str, str]:
        return {}

    app.include_router(router)
    await client.post("/probe/traces-body", json={"password": SECRET})

    finished = spans(exporter)
    assert finished
    assert all(SECRET not in repr(dict(s.attributes)) for s in finished)


async def test_outgoing_calls_carry_no_trace_context(client, exporter):
    from opentelemetry import propagate

    with tracing.tracer().start_as_current_span(tracing.REQUEST_SPAN):
        carrier: dict[str, str] = {}
        propagate.inject(carrier)

    assert carrier == {}


async def test_a_request_with_a_traceparent_joins_the_browsers_trace(client, exporter):
    browser_trace = "0af7651916cd43dd8448eb211c80319c"
    response = await client.get("/probe/traces/1", headers={"traceparent": f"00-{browser_trace}-b7ad6b7169203331-01"})

    finished = spans(exporter)
    assert {format(s.context.trace_id, "032x") for s in finished} == {browser_trace}
    assert response.headers["X-Request-ID"] == browser_trace
    request_span = next(s for s in finished if s.name == "GET /probe/traces/{item_id}")
    assert request_span.parent is not None
    assert format(request_span.parent.span_id, "016x") == "b7ad6b7169203331"


async def test_a_malformed_traceparent_is_ignored(client, exporter):
    response = await client.get("/probe/traces/1", headers={"traceparent": "not-a-trace-parent"})

    assert response.status_code == 200
    assert len(response.headers["X-Request-ID"]) == 32
    assert next(s for s in spans(exporter) if s.name == "GET /probe/traces/{item_id}").parent is None
