"""Print why a failed Claude Code session failed: `usage-limit`, `auth-or-api` or `other`.

Reads claude-code-action's `execution_file`: a JSON list of the Agent SDK messages of the session.
Only how the session ended counts, so a failure the session recovered from never decides:

- `usage-limit`: the final `result` message is an error whose `result` text starts with one of
  the SDK's usage-limit messages (`USAGE_LIMIT_ERROR_PREFIXES` in @anthropic-ai/claude-agent-sdk,
  e.g. "You've hit your limit · resets 5pm").
- `auth-or-api`: the final result is an error and the last assistant message, the one the session
  ended on, carries an SDK `error` that no issue can cause: the OAuth token or account was refused
  (`authentication_failed`, ...) or the Claude API failed (`server_error`, `overloaded`, ...).
- `other`: anything else, a missing or unreadable file included.

Logs of a public repo are public, so nothing of the file's content is ever printed, not even in
an error. Always exits 0. The pickup run: docs/agents/pickup-run.md.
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

# `SDKAssistantMessageError` values caused by the token, the account or the API, never by the
# issue. Left out: `invalid_request`, `max_output_tokens` and `unknown`, which the work can cause.
AUTH_OR_API_ERRORS = frozenset(
    {
        "authentication_failed",
        "oauth_org_not_allowed",
        "account_on_hold",
        "verification_required",
        "billing_error",
        "cloud_credential_error",
        "model_not_found",
        "rate_limit",
        "overloaded",
        "server_error",
    }
)


def last_message(messages: list[object], message_type: str) -> dict[str, object] | None:
    """The session's last message of `message_type`, or None when it has none."""
    for message in reversed(messages):
        if isinstance(message, dict) and message.get("type") == message_type:
            return message
    return None


def failure_kind(messages: list[object]) -> str:
    """`usage-limit`, `auth-or-api` or `other` for a session's messages."""
    result = last_message(messages, "result")
    if result is None or not result.get("is_error"):
        return "other"
    text = result.get("result")
    if isinstance(text, str) and text.startswith(USAGE_LIMIT_PREFIXES):
        return "usage-limit"
    assistant = last_message(messages, "assistant")
    if assistant is not None and assistant.get("error") in AUTH_OR_API_ERRORS:
        return "auth-or-api"
    return "other"


def classify(path: str) -> str:
    """The failure kind for the execution file at `path`; `other` when it can't be read."""
    try:
        with open(path, encoding="utf-8") as file:
            messages = json.load(file)
    except (OSError, ValueError, RecursionError):
        return "other"
    return failure_kind(messages) if isinstance(messages, list) else "other"


if __name__ == "__main__":
    print(classify(sys.argv[1] if len(sys.argv) > 1 else ""))
