"""The structured log line (request id, no login tokens) and the retry delays."""

import json
import logging

import pytest
from app import config, messaging
from app.logs import JsonFormatter, current_request_id

TOKEN = ".".join(["0b8a7c2e-5f0e-4f8e-8d51-6d1d3f9b2a10", "1893456000", "ab" * 32])


def _line(message: str, *args: object) -> dict[str, object]:
    record = logging.LogRecord("test", logging.INFO, __file__, 1, message, args, None)
    parsed: dict[str, object] = json.loads(JsonFormatter("service").format(record))
    return parsed


def test_a_log_line_is_one_json_object_carrying_the_request_id() -> None:
    reset = current_request_id.set("abc123")
    try:
        line = _line("Hello %s", "world")
    finally:
        current_request_id.reset(reset)

    assert (line["message"], line["request_id"], line["level"]) == ("Hello world", "abc123", "INFO")


def test_a_login_token_or_bearer_value_never_reaches_a_log_line() -> None:
    line = _line("token %s and header %s", TOKEN, "Bearer secret-value")

    assert TOKEN not in json.dumps(line)
    assert "secret-value" not in json.dumps(line)


@pytest.mark.parametrize(("attempt", "delay"), [(0, 1), (1, 2), (2, 4)])
def test_the_delay_before_a_retry_grows(attempt: int, delay: float, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(config, "RETRY_BASE_DELAY_SECONDS", 1.0)

    assert messaging.retry_delay_seconds(attempt) == delay


def test_each_retry_has_its_own_queue_so_a_short_wait_is_never_held_up_behind_a_long_one() -> None:
    assert [messaging.retry_queue_name("work", attempt) for attempt in range(3)] == [
        "work.retry.0",
        "work.retry.1",
        "work.retry.2",
    ]
