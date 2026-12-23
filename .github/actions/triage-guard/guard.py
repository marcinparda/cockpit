#!/usr/bin/env python3
"""PreToolUse hook for the weekly follow-up triage run: a check outside the prompt.

Blocks (exit 2) what the run must not do, whatever the prompt says:
- Write or Edit outside the runner's temp folder (RUNNER_TEMP);
- `gh issue edit|close|reopen|comment|delete|lock|unlock|transfer|pin|unpin` on an issue that is not a weekly issue
  (title starting "Weekly follow-up triage"); `gh issue create` is always allowed.
Docs: docs/agents/weekly-followup-triage.md

Env: RUNNER_TEMP, GH_TOKEN. Stdin: the hook's JSON ({tool_name, tool_input}).
"""

import json
import os
import re
import shlex
import subprocess
import sys

TITLE_PREFIX = "Weekly follow-up triage"
WRAPPERS = {"bash", "sh", "xargs", "eval", "env", "command", "exec", "sudo"}
GUARDED = {"edit", "close", "reopen", "comment", "delete", "lock", "unlock", "transfer", "pin", "unpin"}


def weekly_title(number: str) -> bool:
    result = subprocess.run(
        ["gh", "issue", "view", number, "--json", "title", "--jq", ".title"], capture_output=True, text=True
    )
    return result.returncode == 0 and result.stdout.strip().startswith(TITLE_PREFIX)


def check_write(tool_input: dict) -> str | None:
    temp = os.path.realpath(os.environ.get("RUNNER_TEMP", "/nonexistent"))
    path = os.path.realpath(str(tool_input.get("file_path", "")))
    if path != temp and not path.startswith(temp + os.sep):
        return f"writes are allowed only in {temp}, not {path}"
    return None


def split_commands(command: str) -> list[str] | None:
    """Split on the separators the shell sees: `;`, `&`, `|` (so also `&&`, `||`) and line breaks,
    outside quotes and not escaped. None when a quote is left open."""
    segments, current, quote, escaped = [], [], "", False
    for char in command:
        current.append(char)
        if escaped:
            escaped = False
        elif char == "\\" and quote != "'":
            escaped = True
        elif quote:
            if char == quote:
                quote = ""
        elif char in "'\"":
            quote = char
        elif char in ";&|\n":
            current.pop()
            segments.append("".join(current))
            current = []
    if quote:
        return None
    segments.append("".join(current))
    return segments


def substitutes_gh_issue(command: str) -> bool:
    # Command substitution is live outside single quotes, also inside double quotes.
    live = re.sub(r"'[^']*'", "''", command)
    return bool(re.search(r"(\$\(|`)[^`]*\bgh\s+issue\b", live))


def check_bash(command: str) -> str | None:
    # Every `gh issue <verb> ...` in the command, however it is chained.
    segments = split_commands(command)
    if segments is None:
        return "the command could not be parsed"
    if substitutes_gh_issue(command):
        return "gh issue commands must be plain: no command substitution"
    for segment in segments:
        try:
            words = shlex.split(segment)
        except ValueError:
            return "the command could not be parsed"
        if words and words[0] in WRAPPERS and "gh issue" in segment:
            return f"gh issue commands must be plain: not wrapped in {words[0]}"
        if words[:2] != ["gh", "issue"] or len(words) < 3 or words[2] not in GUARDED:
            continue
        if "$(" in segment or "`" in segment:
            return "gh issue commands on an issue must be plain: no command substitution"
        numbers = [w for w in words[3:] if re.fullmatch(r"#?\d+", w)]
        if not numbers or not all(weekly_title(n.lstrip("#")) for n in numbers):
            return f"gh issue {words[2]} is allowed only on the weekly issues ('{TITLE_PREFIX} ...')"
    return None


def main() -> int:
    try:
        event = json.load(sys.stdin)
    except ValueError:
        print("triage-guard: blocked: the hook input is not JSON", file=sys.stderr)
        return 2
    tool, tool_input = event.get("tool_name"), event.get("tool_input") or {}
    reason = None
    if tool in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
        reason = check_write(tool_input)
    elif tool == "Bash":
        reason = check_bash(str(tool_input.get("command", "")))
    if reason:
        print(f"triage-guard: blocked: {reason}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:  # any crash blocks the call: exit 1 would let it through
        print(f"triage-guard: blocked: {error}", file=sys.stderr)
        sys.exit(2)
