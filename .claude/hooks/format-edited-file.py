"""Claude Code PostToolUse hook (Edit, Write, MultiEdit): format and lint the edited file.

- cockpit-app: Prettier --write on files it supports, then ESLint --fix on JS/TS files.
- cockpit-api, .py files: ruff format, then ruff check --fix.
- Anything else, or a git-ignored file: nothing.

Problems left after the fixes go to Claude on stderr with exit 2. Missing tooling never
blocks: one note for the user, exit 0. No typecheck or tests here: `make check` runs them
on push (docs/standards/global/quality-gate.md). Reads the hook JSON on stdin.
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "cockpit-app"
API = ROOT / "cockpit-api"
JS_TS = {".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"}
ESLINT_CONFIGS = ("eslint.config.mjs", "eslint.config.js", "eslint.config.cjs", "eslint.config.ts")
TIMEOUT = 90


def run(cmd: list[str], cwd: Path) -> tuple[int, str]:
    """Run a command in cwd: (returncode, stdout + stderr stripped)."""
    result = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=TIMEOUT)
    return result.returncode, (result.stdout + result.stderr).strip()


def notify(message: str) -> int:
    """Tell the user without blocking Claude."""
    print(json.dumps({"systemMessage": f"format-edited-file: {message}"}))
    return 0


def git_ignored(path: Path) -> bool:
    return subprocess.run(["git", "-C", str(ROOT), "check-ignore", "-q", str(path)]).returncode == 0


def eslint_cwd(path: Path) -> Path | None:
    """The nearest directory with an ESLint config: where `nx lint` runs ESLint for this file."""
    for directory in path.parents:
        if any((directory / name).exists() for name in ESLINT_CONFIGS):
            return directory
        if directory == APP:
            return None
    return None


def format_app_file(path: Path) -> tuple[list[str], str | None]:
    """Prettier then ESLint --fix a cockpit-app file: (problems for Claude, note for the user or None)."""
    bin_dir = APP / "node_modules" / ".bin"
    if not (bin_dir / "prettier").exists():
        return [], (
            "cockpit-app dependencies are missing, so the edit was not formatted or linted. Run: make app-install"
        )
    problems: list[str] = []
    rel = path.relative_to(APP)
    code, output = run([str(bin_dir / "prettier"), "--write", "--ignore-unknown", "--log-level", "warn", str(rel)], APP)
    if code != 0:
        problems.append(f"Prettier could not format {rel}:\n{output}")
    lint_dir = eslint_cwd(path) if path.suffix in JS_TS else None
    if lint_dir is not None:
        eslint = [str(bin_dir / "eslint"), "--fix", "--no-warn-ignored", str(path.relative_to(lint_dir))]
        code, output = run(eslint, lint_dir)
        if code == 1:
            problems.append(f"ESLint problems it could not fix in {rel}:\n{output}")
        elif code != 0:
            return problems, f"ESLint failed to run on {rel} (exit {code})"
    return problems, None


def find_ruff() -> Path | None:
    """cockpit-api's ruff: the in-project .venv first, then the venv `poetry env info` names; None if neither has it."""
    in_project = API / ".venv" / "bin" / "ruff"
    if in_project.exists():
        return in_project
    try:
        code, venv = run(["poetry", "env", "info", "--path"], API)
    except (OSError, subprocess.TimeoutExpired):
        return None
    ruff = Path(venv) / "bin" / "ruff"
    return ruff if code == 0 and ruff.exists() else None


def format_api_file(path: Path) -> tuple[list[str], str | None]:
    """ruff format then ruff check --fix a cockpit-api file: (problems for Claude, note for the user or None)."""
    ruff = find_ruff()
    if ruff is None:
        return [], (
            "cockpit-api dev dependencies are missing, so the edit was not formatted or linted. Run: make api-install"
        )
    rel = path.relative_to(API)
    code, output = run([str(ruff), "format", str(rel)], API)
    if code != 0:
        return [f"ruff could not format {rel}:\n{output}"], None
    formatted = path.read_text()
    code, output = run([str(ruff), "check", "--fix", "--output-format", "concise", str(rel)], API)
    if path.read_text() != formatted:  # a fix can leave lines the formatter would change
        run([str(ruff), "format", str(rel)], API)
    if code != 0:
        return [f"ruff problems it could not fix in {rel}:\n{output}"], None
    return [], None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except ValueError:
        return 0
    file_path = (payload.get("tool_input") or {}).get("file_path")
    if not file_path:
        return 0
    path = Path(file_path).resolve()
    if not path.is_file():
        return 0
    if path.is_relative_to(APP):
        handler = format_app_file
    elif path.is_relative_to(API) and path.suffix == ".py":
        handler = format_api_file
    else:
        return 0
    if git_ignored(path):
        return 0
    try:
        problems, note = handler(path)
    except (OSError, subprocess.TimeoutExpired) as e:
        return notify(f"could not format {path.name}: {e}")
    if problems:
        print("\n\n".join(problems), file=sys.stderr)
        return 2
    if note:
        return notify(note)
    return 0


if __name__ == "__main__":
    sys.exit(main())
