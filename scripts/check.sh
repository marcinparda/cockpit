#!/usr/bin/env bash
# `make check`: run a project's checks (make check-api / check-app / check-reservations-demo) only when that project
# changed since <base>. Changed means committed since <base>, uncommitted, or untracked and
# not ignored. Every changed project runs, and any failure fails the whole run. The repo-level
# standards checks (make standards-check) run whatever changed.
# The gate: docs/standards/global/quality-gate.md
#
# Usage: scripts/check.sh <base>   (the root Makefile passes BASE)
set -uo pipefail

base=${1:?usage: scripts/check.sh <base>}
cd "$(git rev-parse --show-toplevel)" || exit 2

if ! git rev-parse --verify --quiet "$base^{commit}" >/dev/null; then
  echo "make check: base '$base' is not a commit in this clone." >&2
  exit 2
fi
short_base=$(git rev-parse --short "$base")

changed() {
  [ -n "$(git diff --name-only "$base" -- "$1")" ] ||
    [ -n "$(git ls-files --others --exclude-standard -- "$1")" ]
}

status=0
for entry in cockpit-api:check-api cockpit-app:check-app reservations-demo:check-reservations-demo; do
  project=${entry%%:*}
  target=${entry##*:}
  if changed "$project"; then
    make --no-print-directory "$target" BASE="$base" || status=1
  else
    echo "$project: no changes since $short_base, skipping $target"
  fi
done
make --no-print-directory standards-check || status=1
exit "$status"
