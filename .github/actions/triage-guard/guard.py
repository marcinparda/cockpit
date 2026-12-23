#!/usr/bin/env python3
"""PreToolUse hook for the weekly follow-up triage run: a check outside the prompt.

Blocks (exit 2) what the run must not do, whatever the prompt says:
- Write or Edit outside the runner's temp folder (RUNNER_TEMP);
- `gh issue edit|close|reopen|comment|delete|lock|unlock|transfer|pin|unpin` on an issue that is not a weekly issue
  (title starting "Weekly follow-up triage", created by the run's bot, WEEKLY_AUTHOR); `gh issue create` is always allowed;
- a command it cannot read (open quote, `$'...'`) or that runs `gh issue <verb>` through a wrapper or a command
  substitution.
Separators inside quotes are text, not command boundaries.
Docs: docs/agents/weekly-followup-triage.md

Env: RUNNER_TEMP, GH_TOKEN, WEEKLY_AUTHOR (default app/github-actions, how `gh` names the workflow token's author). Stdin: the hook's JSON ({tool_name, tool_input}).
"""

import json
import os
import re
import shlex
import subprocess
import sys

TITLE_PREFIX = "Weekly follow-up triage"
WEEKLY_AUTHOR = "app/github-actions"
WRAPPERS = {"bash", "sh", "xargs", "eval", "env", "command", "exec", "sudo"}
UNPARSABLE = "the command could not be parsed"
SHELL_KEYWORDS = {"{", "}", "!", "if", "then", "elif", "else", "do", "while", "until"}
GUARDED = {"edit", "close", "reopen", "comment", "delete", "lock", "unlock", "transfer", "pin", "unpin"}


def weekly_issue(number: str) -> bool:
    """True when the issue has the weekly title and was written by the run's bot: anyone can title an issue."""
    result = subprocess.run(
        ["gh", "issue", "view", number, "--json", "title,author"], capture_output=True, text=True
    )
    if result.returncode != 0:
        return False
    try:
        issue = json.loads(result.stdout)
        title, author = str(issue["title"]), str((issue.get("author") or {})["login"])
    except (ValueError, KeyError, TypeError):
        return False
    return title.startswith(TITLE_PREFIX) and author == os.environ.get("WEEKLY_AUTHOR", WEEKLY_AUTHOR)


def check_write(tool_input: dict) -> str | None:
    temp = os.path.realpath(os.environ.get("RUNNER_TEMP", "/nonexistent"))
    path = os.path.realpath(str(tool_input.get("file_path", "")))
    if path != temp and not path.startswith(temp + os.sep):
        return f"writes are allowed only in {temp}, not {path}"
    return None


def scan(command: str) -> tuple[list[str], bool] | None:
    """Split a command at the separators the shell sees: `;`, `&`, `|` (so also `&&`, `||`), `(`, `)` and line
    breaks, outside quotes and not escaped. Returns the segments and whether a command substitution (`$(` or a
    backtick) is live, i.e. outside single quotes. None when the command cannot be read safely: an open quote,
    or `$'...'` / `$"..."` quoting, whose escapes this scan does not follow."""
    segments, current, quote, escaped, substitution = [], [], "", False, False
    for index, char in enumerate(command):
        if escaped:
            escaped = False
            if char != "\n":  # a backslash before a line break is a line continuation: both vanish
                current.append("\\" + char)
            continue
        if char == "\\" and quote != "'":
            escaped = True
            continue
        if quote:
            if char == quote:
                quote = ""
            elif quote == '"' and (char == "`" or command.startswith("$(", index)):
                substitution = True
            current.append(char)
            continue
        if char == "$" and command[index + 1 : index + 2] in ("'", '"'):
            return None
        if char in "'\"":
            quote = char
        elif char == "`" or command.startswith("$(", index):
            substitution = True
        if char in ";&|()\n" and not (char == "(" and command[index - 1 : index] == "$"):
            segments.append("".join(current))
            current = []
        else:
            current.append(char)
    if quote or escaped:
        return None
    segments.append("".join(current))
    return segments, substitution


def command_words(segment: str) -> list[str]:
    """The words of a segment, without leading env assignments and shell keywords."""
    words = shlex.split(segment)
    while words and (words[0] in SHELL_KEYWORDS or re.fullmatch(r"\w+=.*", words[0])):
        words = words[1:]
    return words


def check_bash(command: str) -> str | None:
    # Every `gh issue <verb> ...` in the command, however it is chained.
    scanned = scan(command)
    if scanned is None:
        return UNPARSABLE
    segments, substitution = scanned
    if substitution and re.search(rf"\bgh\s+issue\s+({'|'.join(GUARDED)})\b", command):
        return "gh issue commands on an issue must be plain: no command substitution"
    for segment in segments:
        try:
            words = command_words(segment)
        except ValueError:
            return UNPARSABLE
        if words and words[0] in WRAPPERS and "gh issue" in segment:
            return f"gh issue commands must be plain: not wrapped in {words[0]}"
        if words[:2] != ["gh", "issue"] or len(words) < 3 or words[2] not in GUARDED:
            continue
        numbers = [w for w in words[3:] if re.fullmatch(r"#?\d+", w)]
        if not numbers or not all(weekly_issue(n.lstrip("#")) for n in numbers):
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
