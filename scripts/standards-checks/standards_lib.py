"""Shared helpers for the standards checks in this folder (not a check itself: it is not executable)."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def tracked(*pathspecs: str) -> list[Path]:
    """Files git tracks (or that are untracked and not ignored) under the pathspecs, as absolute paths."""
    out = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", *pathspecs],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return [ROOT / name for name in out.split("\0") if name and (ROOT / name).is_file()]


def rel(path: Path) -> str:
    return str(path.relative_to(ROOT))


def finish(check: str, failures: list[str]) -> None:
    """Print the failures and exit non-zero, or exit 0."""
    if failures:
        print(f"{check}: {len(failures)} violation(s)", file=sys.stderr)
        for failure in failures:
            print(f"  - {failure}", file=sys.stderr)
        sys.exit(1)
    print(f"{check}: ok")
