#!/usr/bin/env python3
"""GitHub Actions rules: same major of an action in every workflow (containers.md) and ADR 0007."""

import re
from collections import defaultdict

from standards_lib import ROOT, finish, rel, tracked

failures: list[str] = []
files = tracked(".github/workflows/*.yml", ".github/actions/**/action.yml")

# Same major in every reference of a remote action.
majors: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
for file in files:
    for number, line in enumerate(file.read_text().splitlines(), 1):
        if match := re.match(r"^\s*(?:-\s+)?uses:\s*([\w.-]+/[\w./-]+)@(\S+)", line):
            action, ref = match.groups()
            major = ref.split(".")[0]
            majors[action][major].append(f"{rel(file)}:{number}")
for action, by_major in majors.items():
    if len(by_major) > 1:
        used = ", ".join(f"{major} ({locations[0]})" for major, locations in sorted(by_major.items()))
        failures.append(f"{action} is referenced at different majors: {used}")

# ADR 0007: the pickup run uses a GitHub-hosted runner.
pickup = ROOT / ".github/workflows/pickup-run.yml"
runners = re.findall(r"^\s*runs-on:\s*(.+?)\s*$", pickup.read_text(), re.MULTILINE)
if not runners or any(runner != "ubuntu-latest" for runner in runners):
    failures.append(f"{rel(pickup)}: every job must run on `ubuntu-latest` (ADR 0007), found {runners}")

finish("workflows", failures)
