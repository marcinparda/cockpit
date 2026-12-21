#!/usr/bin/env python3
"""A migration that exists on master is unchanged on the branch (docs/standards/backend/migrations.md)."""

import os
import subprocess
import sys

from standards_lib import ROOT, finish

VERSIONS = "cockpit-api/alembic/versions"


def git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=False)


base = os.environ.get("BASE") or git("merge-base", "origin/master", "HEAD").stdout.strip()
if not base:
    print("migrations-unchanged: no base. Run `git fetch origin master`, or pass BASE=<ref>.", file=sys.stderr)
    sys.exit(2)

# Compare the working tree with the base; --no-renames makes a rename show as a delete plus an add.
diff = git("diff", "--name-status", "--no-renames", base, "--", VERSIONS)
failures = []
for line in diff.stdout.splitlines():
    status, path = line.split("\t", 1)
    if status != "A":
        failures.append(f"{path}: {'deleted' if status == 'D' else 'modified'} (a migration on master is never changed)")

finish("migrations-unchanged", failures)
