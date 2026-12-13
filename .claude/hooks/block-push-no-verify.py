"""Claude Code PreToolUse hook (Bash): block `git push --no-verify`.

--no-verify skips the pre-push hook, the local half of the quality gate
(docs/standards/global/quality-gate.md). Plain `git push` and `git push -n` (dry run) pass;
wrappers (`env`, `sudo`, `timeout`, `bash -lc`, ...) do not hide a --no-verify.
Reads the hook JSON on stdin; exit 2 blocks the call and stderr tells Claude why.
"""

import json
import re
import sys

from shell_words import commands

# --no-verify and the abbreviations git accepts for it (--no-ver is ambiguous with --no-verbose).
NO_VERIFY = re.compile(r"--no-veri(f|fy)?")
# git options that take their value as the next word.
GIT_OPTIONS_WITH_VALUE = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--exec-path"}

REASON = (
    "Blocked: `git push --no-verify` skips the pre-push hook that runs `make check` "
    "(docs/standards/global/quality-gate.md). Push with plain `git push`; "
    "if `make check` fails, fix what it reports."
)


def pushes_without_verify(words: list[str]) -> bool:
    """True when one simple command (wrappers already stripped) is a git push with --no-verify."""
    if words[0] != "git":
        return False
    i = 1
    while i < len(words) and words[i].startswith("-"):
        i += 2 if words[i] in GIT_OPTIONS_WITH_VALUE else 1
    return i < len(words) and words[i] == "push" and any(NO_VERIFY.fullmatch(w) for w in words[i + 1 :])


def skips_verify(command: str) -> bool:
    """True when any simple command in this shell command line pushes with --no-verify."""
    try:
        return any(pushes_without_verify(words) for words in commands(command))
    except ValueError:  # unbalanced quotes: fall back to a plain search
        return bool(re.search(r"\bgit\b.*\bpush\b.*--no-veri", command))


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        return 0
    if payload.get("tool_name") != "Bash":
        return 0
    if skips_verify(str(payload.get("tool_input", {}).get("command", ""))):
        print(REASON, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
