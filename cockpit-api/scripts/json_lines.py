"""Turns each line read from stdin into a JSON log line on stdout, for the output of programs that print plain text."""

import json
import sys
from datetime import UTC, datetime


def main(logger: str) -> None:
    """Write every stdin line as a JSON log line from `logger`."""
    for line in sys.stdin:
        message = line.rstrip("\n")
        if not message:
            continue
        record = {
            "time": datetime.now(UTC).isoformat(timespec="milliseconds"),
            "level": "INFO",
            "logger": logger,
            "message": message,
        }
        print(json.dumps(record, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "entrypoint")
