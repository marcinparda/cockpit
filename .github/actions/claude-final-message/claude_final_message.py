"""Print the final message of a Claude Code session as a Markdown blockquote, for a hand-back comment.

Reads claude-code-action's `execution_file`: a JSON list of the Agent SDK messages of the session.
The final message is the `result` text of the session's last `result` message: what Claude said
when it ended its turn, such as why it stopped instead of building. Prints nothing when the file
is missing or unreadable or the session has no result text, so the caller keeps its own reason.

The text goes into a comment on the issue, which is as public as the run's log, and nowhere else:
the caller never prints it to the log. It is cut to `MAX_CHARS`. Always exits 0.
The pickup run: docs/agents/pickup-run.md#when-a-run-cant-finish
"""

import json
import sys

MAX_CHARS = 3000


def final_text(messages: list[object]) -> str:
    """The `result` text of the session's last `result` message, or "" when there is none."""
    for message in reversed(messages):
        if isinstance(message, dict) and message.get("type") == "result":
            text = message.get("result")
            return text.strip() if isinstance(text, str) else ""
    return ""


def blockquote(text: str) -> str:
    """`text` cut to `MAX_CHARS` and quoted line by line; "" for an empty text."""
    if not text:
        return ""
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS].rstrip() + " …(cut)"
    return "\n".join(f"> {line}".rstrip() for line in text.splitlines())


def final_message(path: str) -> str:
    """The quoted final message of the execution file at `path`; "" when it can't be read."""
    try:
        with open(path, encoding="utf-8") as file:
            messages = json.load(file)
    except (OSError, ValueError, RecursionError):
        return ""
    return blockquote(final_text(messages)) if isinstance(messages, list) else ""


if __name__ == "__main__":
    print(final_message(sys.argv[1] if len(sys.argv) > 1 else ""))
