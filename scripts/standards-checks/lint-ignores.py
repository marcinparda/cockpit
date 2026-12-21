#!/usr/bin/env python3
"""No per-file lint ignores (docs/standards/backend/python.md): a suppression names one line and says why."""

import re

from standards_lib import finish, rel, tracked

failures: list[str] = []

PATTERNS = [
    (re.compile(r"^\s*#\s*(ruff|flake8):\s*noqa\b", re.IGNORECASE), "file-level `# ruff: noqa`"),
    (re.compile(r"^\s*#\s*mypy:\s*ignore-errors\b"), "file-level `# mypy: ignore-errors`"),
    (re.compile(r"^\s*(//\s*)?@ts-nocheck\b"), "`@ts-nocheck`"),
    (re.compile(r"^\s*/\*\s*eslint-disable(?!-next-line|-line)\b"), "file-level `/* eslint-disable */`"),
    (re.compile(r"^\s*//\s*eslint-disable(?!-next-line|-line)\b"), "file-level `// eslint-disable`"),
    (re.compile(r"^\s*per-file-ignores\s*="), "ruff `per-file-ignores`"),
    (re.compile(r"^\s*ignore_errors\s*=\s*true"), "mypy `ignore_errors = true`"),
]

for file in tracked("cockpit-api", "cockpit-app"):
    if file.suffix not in {".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".toml", ".ini", ".cfg"}:
        continue
    for number, line in enumerate(file.read_text(errors="replace").splitlines(), 1):
        for pattern, label in PATTERNS:
            if pattern.search(line):
                failures.append(f"{rel(file)}:{number}: {label}")

finish("lint-ignores", failures)
