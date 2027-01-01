"""The API's HTTP boundary: a request to the app, observed through the response and the JSON log lines it writes."""

import asyncio
import io
import json
import logging
from collections.abc import Iterator

import pytest
from fastapi import APIRouter
from httpx import ASGITransport, AsyncClient

from src.core.config import settings
from src.core.logging import JsonFormatter, configure_logging
from src.services.brain.errors import NoteNotFound

SECRET_VALUES = [
    "hunter2-password",
    "tok-secret-value-123",
    "session-cookie-value",
    "query-value-xyz",
    "jane@example.com",
]


@pytest.fixture
def log_lines() -> Iterator[io.StringIO]:
    """Every line the app logs, formatted as it is on stdout."""
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.addHandler(handler)
    previous_level = root.level
    root.setLevel(logging.INFO)
    yield stream
    root.removeHandler(handler)
    root.setLevel(previous_level)


def parsed(stream: io.StringIO) -> list[dict]:
    return [json.loads(line) for line in stream.getvalue().splitlines() if line]


@pytest.fixture
def probe_app():
    """The real app with probe routes added for the duration of a test."""
    from src.main import app

    router = APIRouter()

    @router.get("/probe/ok/{item_id}")
    async def ok(item_id: str) -> dict[str, str]:
        logging.getLogger("probe").info("inside the request")
        return {"item": item_id}

    @router.get("/probe/slow/{name}")
    async def slow(name: str) -> dict[str, str]:
        await asyncio.sleep(0.01 if name == "b" else 0.05)
        logging.getLogger("probe").info("slow done", extra={"which": name})
        return {"name": name}

    @router.get("/probe/brain")
    async def brain() -> None:
        raise NoteNotFound("a.md")

    @router.post("/probe/boom")
    async def boom() -> None:
        raise RuntimeError(
            "database exploded for jane@example.com with Bearer tok-secret-value-123 "
            "[parameters: ('hunter2-password',)]"
        )

    before = list(app.router.routes)
    app.include_router(router)
    yield app
    app.router.routes[:] = before


@pytest.fixture
async def probe_client(probe_app):
    async with AsyncClient(
        transport=ASGITransport(app=probe_app, raise_app_exceptions=False), base_url="http://test"
    ) as c:
        yield c


async def test_every_line_is_json_and_carries_the_request_id_of_the_response(probe_client, log_lines):
    response = await probe_client.get("/probe/ok/42")

    request_id = response.headers["x-request-id"]
    assert len(request_id) == 32 and int(request_id, 16)
    lines = parsed(log_lines)
    assert {"time", "level", "logger", "message"} <= lines[0].keys()
    assert [line["request_id"] for line in lines] == [request_id, request_id]
    assert lines[0]["message"] == "inside the request"


async def test_request_line_holds_only_the_allowlisted_fields(probe_client, log_lines):
    await probe_client.get("/probe/ok/item-77731?q=query-value-xyz")

    line = parsed(log_lines)[-1]
    assert line["message"] == "request"
    assert (line["method"], line["route"], line["status"]) == ("GET", "/probe/ok/{item_id}", 200)
    assert isinstance(line["duration_ms"], float)
    assert "item-77731" not in json.dumps(line)


async def test_concurrent_requests_do_not_share_or_mix_request_ids(probe_client, log_lines):
    a, b = await asyncio.gather(probe_client.get("/probe/slow/a"), probe_client.get("/probe/slow/b"))

    ids = {"a": a.headers["x-request-id"], "b": b.headers["x-request-id"]}
    assert ids["a"] != ids["b"]
    for line in parsed(log_lines):
        if line["message"] == "slow done":
            assert line["request_id"] == ids[line["which"]]


async def test_unhandled_error_is_a_generic_500_with_one_error_line_and_a_stack_trace(probe_client, log_lines):
    response = await probe_client.post("/probe/boom")

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal Server Error"}
    errors = [line for line in parsed(log_lines) if line["level"] == "ERROR"]
    assert len(errors) == 1
    assert errors[0]["request_id"] == response.headers["x-request-id"]
    assert "Traceback" in errors[0]["exception"] and "RuntimeError" in errors[0]["exception"]
    assert [line["status"] for line in parsed(log_lines) if line["message"] == "request"] == [500]


async def test_browsers_on_allowed_origins_can_read_the_header_on_success_and_failure(probe_client):
    origin = str(settings.CORS_ORIGINS[0] if isinstance(settings.CORS_ORIGINS, list) else settings.CORS_ORIGINS)

    for response in (
        await probe_client.get("/probe/ok/1", headers={"Origin": origin}),
        await probe_client.post("/probe/boom", headers={"Origin": origin}),
        await probe_client.get("/probe/nowhere", headers={"Origin": origin}),
    ):
        assert response.headers["x-request-id"]
        assert "x-request-id" in response.headers["access-control-expose-headers"].lower()


async def test_brain_errors_keep_their_response_and_are_not_unhandled_errors(probe_client, log_lines):
    response = await probe_client.get("/probe/brain")

    assert response.status_code == 404
    assert response.json() == {
        "error": {"code": "not_found", "message": "Note not found: a.md", "details": {"path": "a.md"}}
    }
    assert [line for line in parsed(log_lines) if line["level"] == "ERROR"] == []


async def test_nothing_personal_sent_in_a_request_reaches_the_logs(probe_client, log_lines):
    password, token, cookie, query, email = SECRET_VALUES
    for path, method in (("/probe/ok/1", "get"), ("/probe/boom", "post")):
        await probe_client.request(
            method,
            f"{path}?search={query}",
            json={"email": email, "password": password},
            headers={"Authorization": f"Bearer {token}", "Cookie": f"access_token={cookie}"},
        )

    output = log_lines.getvalue()
    assert "Traceback" in output  # the stack trace of the failing request is logged, and still holds no secret
    for secret in SECRET_VALUES:
        assert secret not in output


@pytest.fixture
def restore_logging():
    """Put the root and uvicorn loggers back as they were after a test reconfigured them."""
    names = ["", "uvicorn", "uvicorn.error", "uvicorn.access"]
    saved = [
        (
            n,
            logging.getLogger(n).handlers[:],
            logging.getLogger(n).level,
            logging.getLogger(n).propagate,
            logging.getLogger(n).disabled,
        )
        for n in names
    ]
    yield
    for name, handlers, level, propagate, disabled in saved:
        target = logging.getLogger(name)
        target.handlers[:], target.level, target.propagate, target.disabled = handlers, level, propagate, disabled


def test_configure_logging_writes_json_for_the_web_servers_own_lines(capsys, restore_logging):
    uvicorn_logger = logging.getLogger("uvicorn.error")
    uvicorn_logger.handlers = [logging.StreamHandler()]
    configure_logging()
    uvicorn_logger.info("Started server process [1]")
    logging.getLogger("uvicorn.access").info('127.0.0.1 - "GET /x?token=abc HTTP/1.1" 200')
    try:
        raise ValueError("multi\nline")
    except ValueError:
        logging.getLogger("x").exception("failed")

    lines = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    assert [line["message"] for line in lines] == ["Started server process [1]", "failed"]
    assert lines[0]["logger"] == "uvicorn.error"
    assert "Traceback" in lines[1]["exception"]


def test_a_log_message_is_masked_after_its_arguments_are_filled_in(log_lines):
    logger = logging.getLogger("probe.message")
    logger.info("login of jane@example.com with Bearer tok-secret-value-123 [parameters: ('hunter2-password',)]")
    logger.info("user %s sent %s", "jane@example.com", "Bearer tok-secret-value-123")
    logger.info("params %s", "[parameters: ('hunter2-password',)]")

    output = log_lines.getvalue()
    for secret in SECRET_VALUES:
        assert secret not in output
    assert "[email]" in parsed(log_lines)[1]["message"]


async def test_a_jwt_error_during_token_validation_is_logged_by_class_only(probe_client, log_lines, monkeypatch):
    from jose import JWTError

    from src.common.middleware import jwt_validation

    class _Session:
        async def __aenter__(self):
            return object()

        async def __aexit__(self, *exc):
            return False

    async def raise_jwt_error(*_args):
        raise JWTError("bad token for hunter2-password")

    monkeypatch.setattr(jwt_validation.jwt_codec, "extract_token_id", lambda _t: "jti")
    monkeypatch.setattr(jwt_validation, "async_session_maker", lambda: _Session())
    monkeypatch.setattr(jwt_validation.tokens_service, "is_access_token_valid", raise_jwt_error)

    response = await probe_client.get("/probe/ok/1", cookies={"access_token": "whatever"})

    assert response.status_code == 200
    warnings = [line for line in parsed(log_lines) if line["level"] == "WARNING"]
    assert [line["message"] for line in warnings] == ["JWT error during token validation: JWTError"]
    assert "hunter2-password" not in log_lines.getvalue()
