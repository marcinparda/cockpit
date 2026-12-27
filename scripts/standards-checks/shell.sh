#!/usr/bin/env bash
# Standards check: the backup and restore scripts pass shellcheck and start with
# `set -euo pipefail` (docs/standards/backend/operations.md).
set -euo pipefail

scripts=(
  deployment-scripts/backup.sh
  deployment-scripts/restore.sh
  deployment-scripts/tests/redis-backup-restore.sh
  deployment-scripts/deploy-observability.sh
  scripts/observability-smoke-test.sh
)

status=0
shellcheck "${scripts[@]}" || status=1

for script in "${scripts[@]}"; do
  # The first line that is neither blank nor a comment must be the strict-mode line.
  # grep -m 1, not `| head -n 1`: under pipefail grep can die of SIGPIPE once head exits.
  first=$(grep -m 1 -v -E '^[[:space:]]*(#|$)' "$script" || true)
  if [[ "$first" != 'set -euo pipefail' ]]; then
    echo "$script: must start with 'set -euo pipefail', found: ${first:-<empty>}" >&2
    status=1
  fi
done
exit "$status"
