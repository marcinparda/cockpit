#!/usr/bin/env bash
# Standards check: gitleaks finds no secret in the files git would commit (default rules, no config).
# It scans the working-tree copy of every tracked file and every untracked file that is not
# ignored; gitignored local files (.env, .claude/settings.local.json) never reach a commit.
set -euo pipefail

scan=$(mktemp -d)
trap 'rm -rf "$scan"' EXIT

# Tracked files deleted from the working tree are still listed; skip them.
git ls-files -z --cached --others --exclude-standard \
  | tar --null --files-from=- --ignore-failed-read -cf - 2>/dev/null \
  | tar -xf - -C "$scan"

cd "$scan"
gitleaks dir --no-banner --redact .
