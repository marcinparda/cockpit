#!/usr/bin/env python3
"""Dependency rules of docs/standards/global/conventions.md: exact pins, no `--legacy-peer-deps`, `npm audit` clean."""

import json
import re
import subprocess

from standards_lib import ROOT, finish, rel, tracked

failures: list[str] = []
EXACT = re.compile(r"^\d+\.\d+\.\d+(-[\w.]+)?$")
SECTIONS = ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies", "overrides")


def check_pins(entries: dict, where: str, path: str) -> None:
    for name, version in entries.items():
        if isinstance(version, dict):
            check_pins(version, where, f"{path} > {name}")
        elif not EXACT.match(version):
            failures.append(f"{where}: {path} > {name} is `{version}`, not an exact version")


for manifest in tracked("cockpit-app/package.json", "cockpit-app/**/package.json"):
    package = json.loads(manifest.read_text())
    for section in SECTIONS:
        check_pins(package.get(section, {}), rel(manifest), section)

# `--legacy-peer-deps` hides peer conflicts: not in code, config or CI (docs may say never to use it).
for file in tracked(".github", "cockpit-app", "cockpit-api", "deployment-scripts", "Makefile", ".npmrc"):
    if file.suffix in {".md", ".json", ".svg", ".png", ".ico"} and file.name != "package.json":
        continue
    try:
        text = file.read_text()
    except UnicodeDecodeError:
        continue
    if "legacy-peer-deps" in text:
        failures.append(f"{rel(file)}: uses `legacy-peer-deps`")

audit = subprocess.run(
    ["npm", "audit", "--package-lock-only", "--json"], cwd=ROOT / "cockpit-app", capture_output=True, text=True, check=False
)
try:
    counts = json.loads(audit.stdout)["metadata"]["vulnerabilities"]
except (json.JSONDecodeError, KeyError):
    failures.append(f"npm audit did not report: {(audit.stderr or audit.stdout).strip()[:300]}")
else:
    if counts.get("total"):
        failures.append(f"`npm audit` in cockpit-app reports {counts}; run `npm audit` for the advisories")

finish("dependencies", failures)
