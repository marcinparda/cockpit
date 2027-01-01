#!/usr/bin/env python3
"""PreToolUse hook for the weekly follow-up triage run: a check outside the prompt.

Blocks (exit 2) what the run must not do, whatever the prompt says:
- Write or Edit outside the runner's temp folder (RUNNER_TEMP);
- `gh issue edit|close|reopen|comment|delete|lock|unlock|transfer|pin|unpin` on an issue that is not a weekly issue
  (title starting "Weekly follow-up triage", created by the run's bot, WEEKLY_AUTHOR); `gh issue create` is always allowed;
- a command it cannot read (open quote, `$'...'`), whose command word it cannot work out (a variable, a glob), that
  runs a shell, `xargs`, `eval`, `source` or an interpreter other than the marking script (it cannot see what
  they run), names `gh` or a shell as an argument of another command, or that runs `gh issue <verb>` through a
  command substitution. The command word is worked out after leading redirects, assignments, wrappers (`timeout`,
  `time`, `nohup`, `env`, ...) with their options, and flags of `gh` (`-R`); `gh issue` allows only
  `create|list|view|status` and the guarded verbs on weekly issues, and no `GH_*` variable or other `--repo`.
Separators inside quotes are text, not command boundaries.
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
# How `gh` names the author of an issue created with the workflow's GITHUB_TOKEN.
WEEKLY_AUTHOR = "app/github-actions"
# Shells and things that run text or a file the guard cannot read.
SHELLS = {
    "bash", "sh", "zsh", "dash", "ksh", "csh", "tcsh", "fish", "busybox", "xargs", "eval", "source", ".",
    "function", "trap", "alias", "coproc", "export", "declare", "typeset", "readonly",
}
# Interpreters run code the guard cannot read; only the marking script is allowed.
INTERPRETERS = {"python", "python3", "perl", "node", "ruby", "php", "awk", "gawk"}
MARK_SCRIPT = ".github/actions/mark-item/mark_item.py"
# Wrappers that run the next command, with the options that take a value.
TRANSPARENT = {
    "timeout": {"-k", "-s", "--kill-after", "--signal"},
    "time": set(),
    "nohup": set(),
    "nice": {"-n", "--adjustment"},
    "ionice": {"-c", "-n", "-p"},
    "stdbuf": {"-i", "-o", "-e"},
    "setsid": set(),
    "env": {"-u", "-C", "--unset", "--chdir"},
    "command": set(),
    "builtin": set(),
    "exec": {"-a"},
    "sudo": {"-u", "-g", "-h", "-p", "-C", "-D", "-R", "-T", "-U"},
}
# Options of the wrappers that take no value.
NO_VALUE = {"-p", "-i", "-E", "-H", "-n", "-v", "--", "--foreground", "--preserve-status"}
READ_OR_CREATE = {"create", "list", "view", "status"}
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
    return title.startswith(TITLE_PREFIX) and author == WEEKLY_AUTHOR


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


def is_redirect(word: str) -> str | None:
    """None when the word is not a redirect; else the part after the operator ('' when the target is the next word)."""
    match = re.fullmatch(r"(?:\d*|&)(?:>>|>|<<<|<<|<)[&|]?(.*)", word)
    return None if match is None else match.group(1)


def command_words(segment: str) -> list[str]:
    """The words of a segment, without leading env assignments, redirects and shell keywords."""
    words = shlex.split(segment)
    while words:
        if words[0] in SHELL_KEYWORDS:
            words = words[1:]
        elif re.fullmatch(r"\w+=.*", words[0]):
            if words[0].startswith("GH_"):
                raise ValueError("GH_ variables change what gh talks to")
            words = words[1:]
        elif (target := is_redirect(words[0])) is not None:
            words = words[1:] if target else words[2:]
        else:
            break
    return words


def unwrap(words: list[str]) -> tuple[list[str], bool]:
    """Drop transparent wrappers (`timeout 5`, `time`, `nohup`, `env X=1`, ...) with their own options, then redirects
    and assignments again. Raises ValueError when an option is not known. Returns the words and whether a wrapper
    was dropped."""
    wrapped = False
    while words and os.path.basename(words[0]) in TRANSPARENT:
        name, takes_value = os.path.basename(words[0]), TRANSPARENT[os.path.basename(words[0])]
        rest, index = words[1:], 0
        while index < len(rest) and rest[index].startswith("-") and rest[index] != "-":
            if rest[index] in takes_value:
                index += 2
            elif rest[index] in NO_VALUE:
                index += 1
            else:
                raise ValueError(f"option {rest[index]} of {name} is not known to the guard")
        rest = rest[index:]
        if name == "timeout":
            rest = rest[1:]  # the duration
        words, wrapped = command_words(shlex.join(rest)), True
    return words, wrapped


def skip_gh_flags(words: list[str], index: int) -> int | None:
    """Index of the first word from `index` on that is not a flag of gh itself; None for a flag it does not know."""
    while index < len(words) and words[index].startswith("-"):
        if words[index] in ("-R", "--repo"):
            index += 2
        elif words[index].startswith("--repo=") or words[index] in ("--help", "-h", "--version"):
            index += 1
        else:
            return None
    return index


def check_gh(words: list[str]) -> str | None:
    """`words` start with gh (flags of gh itself may follow): allow what cannot change a foreign issue."""
    index = skip_gh_flags(words, 1)
    if index is None:
        return "a flag of gh is not known to the guard"
    if index >= len(words):
        return None
    if words[index] in ("alias", "extension"):
        return f"gh {words[index]} is not allowed"
    if words[index] != "issue":
        return None
    index = skip_gh_flags(words, index + 1)
    if index is None:
        return "a flag of gh is not known to the guard"
    if index >= len(words):
        return "gh issue needs a verb the guard can read"
    verb, args = words[index], words[index + 1 :]
    if verb in READ_OR_CREATE:
        return None
    if verb not in GUARDED:
        return f"gh issue {verb} is not allowed"
    if any(w in ("-R", "--repo") or w.startswith("--repo=") for w in words):
        return f"gh issue {verb} must not name another repository"
    if any(re.search(r"://|\S#\d|^\d+\D", w) for w in args):
        return f"gh issue {verb}: name issues by plain number"
    numbers = [w for w in args if re.fullmatch(r"#?\d+", w)]
    if not numbers or not all(weekly_issue(n.lstrip("#")) for n in numbers):
        return f"gh issue {verb} is allowed only on the weekly issues ('{TITLE_PREFIX} ...')"
    return None


def check_bash(command: str) -> str | None:
    scanned = scan(command)
    if scanned is None:
        return UNPARSABLE
    segments, substitution = scanned
    if substitution:
        plain = re.sub(r"['\"\\]", "", command)
        if re.search(rf"\bissue\b[\s\S]*\b({'|'.join(GUARDED)})\b", plain):
            return "gh issue commands on an issue must be plain: no command substitution"
    for segment in segments:
        try:
            words, wrapped = unwrap(command_words(segment))
        except ValueError as error:
            return f"{UNPARSABLE}: {error}"
        if not words:
            continue
        name = os.path.basename(words[0])
        if re.search(r"[$`*?\[\]{}~]", words[0]):
            return f"the command word {words[0]!r} cannot be worked out"
        if name in SHELLS:
            return f"{name} is not allowed: the guard cannot see what it runs"
        if name != "gh":
            if "/" in words[0]:
                return f"{words[0]} is not allowed: run commands by name"
            if name in INTERPRETERS and words[:2] != ["python3", MARK_SCRIPT]:
                return f"{name} is not allowed: the guard cannot see what it runs"
            if any(os.path.basename(w) == "gh" or os.path.basename(w) in SHELLS for w in words[1:]):
                return "gh and shells must be run plainly, not as an argument of another command"
            continue
        reason = check_gh(words)
        if reason:
            return reason
        if substitution and ("$(" in segment or "`" in segment) and words[1:3] != ["issue", "create"]:
            return "gh issue commands on an issue must be plain: no command substitution"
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
