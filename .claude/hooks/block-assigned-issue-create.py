"""Claude Code PreToolUse hook (Bash): block `gh issue create` with an assignee.

An assignee on an issue means someone is working on it, and the pickup run skips assigned
`ready-for-agent` issues (docs/agents/pickup-run.md), so a new issue is never assigned
(docs/agents/issue-tracker.md). Claiming an issue (`gh issue edit --add-assignee`) and PR
assignees (`gh pr create --assignee`) pass; wrappers (`env`, `bash -lc`, ...) do not hide
an assignee. Reads the hook JSON on stdin; exit 2 blocks the call and stderr tells Claude why.
"""

import json
import re
import sys

from shell_words import commands

# `gh issue create` options that take their value as the next word, so a value such as a
# title starting with `-a` is not read as an assignee.
OPTIONS_WITH_VALUE = {
    "-t",
    "--title",
    "-b",
    "--body",
    "-F",
    "--body-file",
    "-l",
    "--label",
    "-m",
    "--milestone",
    "-p",
    "--project",
    "-R",
    "--repo",
    "-T",
    "--template",
    "--recover",
}
# `-a x`, `-ax`, `--assignee x`, `--assignee=x`.
ASSIGNEE = re.compile(r"-a.*|--assignee(=.*)?")

REASON = (
    "Blocked: `gh issue create` with an assignee. An assignee means someone is working on the "
    "issue, and the pickup run skips assigned ready-for-agent issues (docs/agents/issue-tracker.md). "
    "Create the issue without --assignee; assignees go on PRs (/pr)."
)


def creates_assigned_issue(words: list[str]) -> bool:
    """True when one simple command (wrappers already stripped) is `gh issue create` with an assignee."""
    if words[:3] not in (["gh", "issue", "create"], ["gh", "issue", "new"]):
        return False
    i = 3
    while i < len(words):
        word = words[i]
        if word in OPTIONS_WITH_VALUE:
            i += 2
            continue
        if ASSIGNEE.fullmatch(word):
            return True
        i += 1
    return False


def assigns_new_issue(command: str) -> bool:
    """True when any simple command in this shell command line creates an assigned issue."""
    try:
        return any(creates_assigned_issue(words) for words in commands(command))
    except ValueError:  # unbalanced quotes: fall back to a plain search
        return bool(re.search(r"\bgh\s+issue\s+(create|new)\b.*\s(-a|--assignee)", command))


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        return 0
    if payload.get("tool_name") != "Bash":
        return 0
    if assigns_new_issue(str(payload.get("tool_input", {}).get("command", ""))):
        print(REASON, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
