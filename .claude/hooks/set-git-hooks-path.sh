#!/usr/bin/env bash
# Claude Code SessionStart hook: point this clone at the checked-in git hooks (.githooks/),
# so `git push` runs the pre-push gate in fresh and cloud clones too.
# The gate: docs/standards/global/quality-gate.md
# Idempotent and silent (SessionStart stdout lands in Claude's context); always exits 0.

cat >/dev/null 2>&1 # the hook JSON on stdin is not needed

root=$(git -C "${CLAUDE_PROJECT_DIR:-$PWD}" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -f "$root/.githooks/pre-push" ] || exit 0
if [ "$(git -C "$root" config --get core.hooksPath)" != ".githooks" ]; then
  git -C "$root" config core.hooksPath .githooks >/dev/null 2>&1
fi
exit 0
