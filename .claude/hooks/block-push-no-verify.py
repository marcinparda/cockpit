"""Claude Code PreToolUse hook (Bash): block `git push --no-verify`.

--no-verify skips the pre-push hook, the local half of the quality gate
(docs/standards/global/quality-gate.md). Plain `git push` and `git push -n` (dry run) pass.
Reads the hook JSON on stdin; exit 2 blocks the call and stderr tells Claude why.
"""

import json
import re
import shlex
import sys

# --no-verify and the abbreviations git accepts for it (--no-ver is ambiguous with --no-verbose).
NO_VERIFY = re.compile(r"--no-veri(f|fy)?")
# git options that take their value as the next word.
GIT_OPTIONS_WITH_VALUE = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--exec-path"}
SHELLS = {"bash", "sh", "zsh"}

REASON = (
    "Blocked: `git push --no-verify` skips the pre-push hook that runs `make check` "
    "(docs/standards/global/quality-gate.md). Push with plain `git push`; "
    "if `make check` fails, fix what it reports."
)


def simple_commands(command):
    """Split a shell command line into its simple commands, as word lists."""
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    current = []
    for token in lexer:
        if token and set(token) <= set(";&|()\n"):
            if current:
                yield current
            current = []
        else:
            current.append(token)
    if current:
        yield current


def pushes_without_verify(words):
    while words and "=" in words[0] and not words[0].startswith("-"):  # VAR=value prefixes
        words = words[1:]
    if not words:
        return False
    program = words[0].rsplit("/", 1)[-1]
    if program in SHELLS and "-c" in words[1:-1]:
        return skips_verify(words[words.index("-c", 1) + 1])
    if program != "git":
        return False
    i = 1
    while i < len(words) and words[i].startswith("-"):
        i += 2 if words[i] in GIT_OPTIONS_WITH_VALUE else 1
    return i < len(words) and words[i] == "push" and any(NO_VERIFY.fullmatch(w) for w in words[i + 1 :])


def skips_verify(command):
    try:
        return any(pushes_without_verify(words) for words in simple_commands(command))
    except ValueError:  # unbalanced quotes: fall back to a plain search
        return bool(re.search(r"\bgit\b.*\bpush\b.*--no-veri", command))


def main():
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
