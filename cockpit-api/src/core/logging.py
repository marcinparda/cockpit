"""JSON logging: one JSON object per stdout line, each carrying the id of the request being served."""

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

from opentelemetry import trace

from src.common.redaction import mask

# Attributes every LogRecord has; anything else on a record came from `extra=` and is written as a field.
_RECORD_ATTRIBUTES = frozenset(vars(logging.makeLogRecord({}))) | {"message", "asctime", "taskName"}


def current_request_id() -> str | None:
    """The trace ID of the request being served as 32 hex characters, or None outside a request."""
    context = trace.get_current_span().get_span_context()
    return format(context.trace_id, "032x") if context.is_valid else None


class JsonFormatter(logging.Formatter):
    """Formats a record as one JSON line: time, level, logger, message, the request ID and any `extra` fields.

    The message is masked after its arguments are filled in; `extra` fields are not. An exception, with its whole stack trace, is one string field `exception`, masked like MCP error messages so
    an exception message echoing an email, a token or SQL parameters doesn't reach the log.
    """

    def format(self, record: logging.LogRecord) -> str:
        """Render the record as a single-line JSON object."""
        line: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": mask(record.getMessage()),
        }
        request_id = current_request_id()
        if request_id:
            line["request_id"] = request_id
        line.update({k: v for k, v in vars(record).items() if k not in _RECORD_ATTRIBUTES})
        if record.exc_info:
            line["exception"] = mask(self.formatException(record.exc_info))
        if record.stack_info:
            line["stack"] = mask(self.formatStack(record.stack_info))
        return json.dumps(line, ensure_ascii=False, default=str)


def configure_logging(level: int = logging.INFO) -> None:
    """Send every log line to stdout as JSON, the web server's own lines included.

    uvicorn installs its own plain-text handlers before it imports the app; they are replaced so its lines flow to the
    root handler. Its access log is switched off: it writes the raw URL, query values included, and the request
    middleware writes the allowlisted request line instead.
    """
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=level, handlers=[handler], force=True)
    for name in ("uvicorn", "uvicorn.error"):
        server_logger = logging.getLogger(name)
        server_logger.handlers.clear()
        server_logger.propagate = True
    access = logging.getLogger("uvicorn.access")
    access.disabled = True
