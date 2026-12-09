"""Print `usage-limit` when a failed Claude Code session stopped on the Claude usage limit, else `other`.

Reads claude-code-action's `execution_file`: a JSON list of the Agent SDK messages of the session.
The usage limit shows in any of three places, so each counts:

- the final `result` message is an error whose `result` text starts with one of the SDK's
  usage-limit messages (`USAGE_LIMIT_ERROR_PREFIXES` in @anthropic-ai/claude-agent-sdk, e.g.
  "You've hit your limit · resets 5pm");
- the latest `rate_limit_event` has `rate_limit_info.status` `rejected`;
- the latest `assistant` message carries `error: "rate_limit"`.

A missing or unreadable file counts as `other`. Logs of a public repo are public, so nothing of
the file's content is ever printed, not even in an error. Always exits 0.
The pickup run: docs/agents/pickup-run.md.
"""

import json
import sys
from typing import Any

# The SDK's prefixes that a Claude Pro/Max subscription can hit, plus the CLI's older wording.
USAGE_LIMIT_PREFIXES = (
    "You've hit your",
    "You've reached your",
    "You're out of extra usage",
    "You're out of usage credits",
    "Claude AI usage limit reached",
)


def last(messages: list[Any], message_type: str) -> dict[str, Any] | None:
    for message in reversed(messages):
        if isinstance(message, dict) and message.get("type") == message_type:
            return message
    return None


def hit_usage_limit(messages: list[Any]) -> bool:
    result = last(messages, "result")
    if result and result.get("is_error") and str(result.get("result", "")).startswith(USAGE_LIMIT_PREFIXES):
        return True
    event = last(messages, "rate_limit_event")
    info = event.get("rate_limit_info") if event else None
    if isinstance(info, dict) and info.get("status") == "rejected":
        return True
    assistant = last(messages, "assistant")
    return bool(assistant and assistant.get("error") == "rate_limit")


def classify(path: str) -> str:
    try:
        with open(path, encoding="utf-8") as file:
            messages = json.load(file)
        return "usage-limit" if isinstance(messages, list) and hit_usage_limit(messages) else "other"
    except Exception:  # noqa: BLE001 - any unreadable file is `other`, and its error text stays unprinted
        return "other"


if __name__ == "__main__":
    print(classify(sys.argv[1] if len(sys.argv) > 1 else ""))
