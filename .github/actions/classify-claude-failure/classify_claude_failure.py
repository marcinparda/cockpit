"""Print `usage-limit` when a failed Claude Code session stopped on the Claude usage limit, else `other`.

Reads claude-code-action's `execution_file`: a JSON list of the Agent SDK messages of the session.
The session hit the usage limit when its final `result` message is an error whose `result` text
starts with one of the SDK's usage-limit messages (`USAGE_LIMIT_ERROR_PREFIXES` in
@anthropic-ai/claude-agent-sdk, e.g. "You've hit your limit · resets 5pm").

A missing or unreadable file counts as `other`. Logs of a public repo are public, so nothing of
the file's content is ever printed, not even in an error. Always exits 0.
The pickup run: docs/agents/pickup-run.md.
"""

import json
import sys

# The SDK's prefixes that a Claude Pro/Max subscription can hit, plus the CLI's older wording.
USAGE_LIMIT_PREFIXES = (
    "You've hit your",
    "You've reached your",
    "You're out of extra usage",
    "You're out of usage credits",
    "Claude AI usage limit reached",
)


def final_result(messages: list[object]) -> dict[str, object] | None:
    """The session's last `result` message, or None when it never produced one."""
    for message in reversed(messages):
        if isinstance(message, dict) and message.get("type") == "result":
            return message
    return None


def hit_usage_limit(messages: list[object]) -> bool:
    """True when the final result is an error carrying one of the usage-limit messages."""
    result = final_result(messages)
    if result is None or not result.get("is_error"):
        return False
    text = result.get("result")
    return isinstance(text, str) and text.startswith(USAGE_LIMIT_PREFIXES)


def classify(path: str) -> str:
    """`usage-limit` or `other` for the execution file at `path`; never raises on a bad file."""
    try:
        with open(path, encoding="utf-8") as file:
            messages = json.load(file)
    except (OSError, ValueError):
        return "other"
    return "usage-limit" if isinstance(messages, list) and hit_usage_limit(messages) else "other"


if __name__ == "__main__":
    print(classify(sys.argv[1] if len(sys.argv) > 1 else ""))
