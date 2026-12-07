"""Claude Code PreToolUse hook (Bash): block `git push --no-verify`.

--no-verify skips the pre-push hook, the local half of the quality gate
(docs/standards/global/quality-gate.md). Plain `git push` and `git push -n` (dry run) pass;
wrappers (`env`, `sudo`, `timeout`, `bash -lc`, ...) do not hide a --no-verify.
Reads the hook JSON on stdin; exit 2 blocks the call and stderr tells Claude why.
"""

import json
import re
import shlex
import sys
from collections.abc import Iterator

# --no-verify and the abbreviations git accepts for it (--no-ver is ambiguous with --no-verbose).
NO_VERIFY = re.compile(r"--no-veri(f|fy)?")
# git options that take their value as the next word.
GIT_OPTIONS_WITH_VALUE = {"-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--exec-path"}
SHELLS = {"bash", "sh", "zsh"}
# A shell flag cluster that includes -c (`-c`, `-lc`, `-ec`): the next word is the command string.
SHELL_C_FLAG = re.compile(r"-[A-Za-z]*c[A-Za-z]*")
# Words that run the rest of the line as a command: their options that take a value as the next
# word, and how many positional words (timeout's duration) come before the command.
WRAPPERS = {
    "env": ({"-u", "--unset", "-C", "--chdir"}, 0),
    "command": (set(), 0),
    "nohup": (set(), 0),
    "sudo": ({"-u", "-g", "-C", "-D", "-p", "-r", "-t", "-U"}, 0),
    "time": ({"-f", "-o"}, 0),
    "timeout": ({"-s", "--signal", "-k", "--kill-after"}, 1),
    "xargs": ({"-a", "-d", "-E", "-I", "-L", "-n", "-P", "-s"}, 0),
}

REASON = (
    "Blocked: `git push --no-verify` skips the pre-push hook that runs `make check` "
    "(docs/standards/global/quality-gate.md). Push with plain `git push`; "
    "if `make check` fails, fix what it reports."
)


def simple_commands(command: str) -> Iterator[list[str]]:
    """Split a shell command line into its simple commands, as word lists."""
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    current: list[str] = []
    for token in lexer:
        if token and set(token) <= set(";&|()\n"):
            if current:
                yield current
            current = []
        else:
            current.append(token)
    if current:
        yield current


def strip_wrappers(words: list[str]) -> list[str]:
    """Drop VAR=value prefixes and wrappers (`env`, `sudo`, `timeout 600`, ...): the words of the command they run."""
    while words:
        while words and "=" in words[0] and not words[0].startswith("-"):  # VAR=value prefixes
            words = words[1:]
        wrapper = words[0].rsplit("/", 1)[-1] if words else ""
        if wrapper not in WRAPPERS:
            return words
        options_with_value, positional = WRAPPERS[wrapper]
        i = 1
        while i < len(words):
            word = words[i]
            if word.startswith("-") and len(word) > 1:
                i += 2 if word in options_with_value else 1
            elif wrapper == "env" and "=" in word:  # env FOO=1 git ...
                i += 1
            else:
                break
        words = words[i + positional :]
    return words


def pushes_without_verify(words: list[str]) -> bool:
    """True when one simple command (as words) pushes with --no-verify, directly, via a wrapper or a shell -c."""
    words = strip_wrappers(words)
    if not words:
        return False
    program = words[0].rsplit("/", 1)[-1]
    if program in SHELLS:
        flag = next((i for i, w in enumerate(words[1:-1], start=1) if SHELL_C_FLAG.fullmatch(w)), None)
        return flag is not None and skips_verify(words[flag + 1])
    if program != "git":
        return False
    i = 1
    while i < len(words) and words[i].startswith("-"):
        i += 2 if words[i] in GIT_OPTIONS_WITH_VALUE else 1
    return i < len(words) and words[i] == "push" and any(NO_VERIFY.fullmatch(w) for w in words[i + 1 :])


def skips_verify(command: str) -> bool:
    """True when any simple command in this shell command line pushes with --no-verify."""
    try:
        return any(pushes_without_verify(words) for words in simple_commands(command))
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
