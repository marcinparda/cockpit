"""Shell parsing shared by the Claude Code PreToolUse hooks.

`commands()` splits a Bash command line into the simple commands it runs, as word lists,
with wrappers (`env`, `sudo`, `timeout 600`, ...) stripped and `bash -c '...'` strings
opened up, so a hook can match the real program and its arguments.
"""

import re
import shlex
from collections.abc import Iterator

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


def commands(command: str) -> Iterator[list[str]]:
    """Each simple command the line runs, wrappers stripped, `bash -c` strings opened up.

    The first word is the program's basename. Raises ValueError on unbalanced quotes.
    """
    for words in simple_commands(command):
        words = strip_wrappers(words)
        if not words:
            continue
        program = words[0].rsplit("/", 1)[-1]
        if program in SHELLS:
            flag = next((i for i, w in enumerate(words[1:-1], start=1) if SHELL_C_FLAG.fullmatch(w)), None)
            if flag is not None:
                yield from commands(words[flag + 1])
            continue
        yield [program, *words[1:]]
