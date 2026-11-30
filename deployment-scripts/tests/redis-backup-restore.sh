#!/bin/bash
# Round trip of the real `backup.sh` Redis section and `restore.sh redis` against a local Redis.
#
# Usage: deployment-scripts/tests/redis-backup-restore.sh
#
# Starts `cockpit_redis_prod` exactly as `deploy-api.sh` does (same image, flags and
# `--restart always`), on a throwaway volume, with `BACKUP_DIR` pointed at a temp dir. Checks:
#   1. `restore.sh redis` with no backup fails and leaves Redis running
#   2. `backup.sh` exits 0 and writes a fresh Redis backup that holds the current data
#   3. after backup → write → restore, the backed-up key is back and the later key is gone
#   4. `restore.sh` prints the key count
#   5. Redis keeps its password and append-only persistence after the restore
#   6. the restored data survives a container restart
#   7. the previous AOF directory was moved aside, not deleted
#
# Refuses to run when a `cockpit_redis_prod` container already exists (e.g. on the Pi).

set -euo pipefail

SCRIPTS="$(cd "$(dirname "$0")/.." && pwd)"
REDIS_IMAGE="$(sed -n 's/^REDIS_IMAGE="\(.*\)"$/\1/p' "${SCRIPTS}/deploy-api.sh")"
: "${REDIS_IMAGE:?could not read REDIS_IMAGE from deploy-api.sh}"
CONTAINER="cockpit_redis_prod"
VOLUME="redis-restore-test-$$"
WORK="$(mktemp -d)"

export REDIS_PASSWORD="restore-test"
export BACKUP_DIR="${WORK}/backups"
# backup.sh walks every service; give the others harmless values so only Redis does real work.
export HOME="${WORK}/home" VIKUNJA_DB_PASSWORD="unused"
mkdir -p "$HOME"

failures=0
pass() { echo "PASS: $*"; }
fail() { echo "FAIL: $*"; failures=$((failures + 1)); }

if docker container inspect "$CONTAINER" >/dev/null 2>&1; then
    echo "A ${CONTAINER} container already exists; refusing to touch it." >&2
    exit 1
fi

cleanup() {
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
    docker volume rm "$VOLUME" >/dev/null 2>&1 || true
    rm -rf "$WORK"
}
trap cleanup EXIT

cli() { docker exec "$CONTAINER" redis-cli -a "$REDIS_PASSWORD" --no-auth-warning "$@"; }

wait_ready() {
    for _ in $(seq 1 30); do
        [[ "$(cli PING 2>/dev/null)" == "PONG" ]] && return 0
        sleep 1
    done
    return 1
}

in_volume() {  # in_volume <shell command>; runs it with the volume at /data
    docker run --rm -v "${VOLUME}:/data" --entrypoint sh "$REDIS_IMAGE" -c "$1"
}

assert_restored() {  # assert_restored <when>
    if [[ "$(cli JSON.GET store:before)" == '{"saved":true}' ]]; then
        pass "key written before the backup is present ${1}"
    else
        fail "key written before the backup is missing ${1}"
    fi
    if [[ "$(cli EXISTS store:after)" == "0" ]]; then
        pass "key written after the backup is gone ${1}"
    else
        fail "key written after the backup is still there ${1}"
    fi
}

echo "Starting ${CONTAINER} (${REDIS_IMAGE}) on volume ${VOLUME}..."
docker volume create "$VOLUME" >/dev/null
docker run -d \
    --name "$CONTAINER" \
    --restart always \
    -v "${VOLUME}:/data" \
    "$REDIS_IMAGE" \
    redis-server --appendonly yes --requirepass "$REDIS_PASSWORD" >/dev/null
wait_ready || { echo "Redis never became ready" >&2; exit 1; }

# ── No backup: clear error, Redis untouched ─────────────────────────────────
mkdir -p "$BACKUP_DIR"
if echo y | "${SCRIPTS}/restore.sh" redis >/dev/null 2>&1; then
    fail "restore.sh redis succeeded with no backup"
else
    pass "restore.sh redis fails when there is no backup"
fi
if [[ "$(cli PING 2>/dev/null)" == "PONG" ]]; then
    pass "Redis is still running after the failed restore"
else
    fail "Redis is not running after the failed restore"
fi

# ── Backup → write → restore ─────────────────────────────────────────────────
cli JSON.SET store:before '$' '{"saved":true}' >/dev/null
touch "${WORK}/before-backup"
sleep 1  # keep the backup's mtime strictly newer than the marker
if backup_output="$("${SCRIPTS}/backup.sh" 2>&1)"; then
    pass "backup.sh exits 0"
else
    fail "backup.sh exited non-zero: ${backup_output}"
fi
backup_file="$(find "$BACKUP_DIR" -name 'redis_*.rdb.gz' -newer "${WORK}/before-backup" | head -1)"
if [[ -n "$backup_file" ]] && gunzip -c "$backup_file" | grep -aq 'store:before'; then
    pass "backup.sh wrote a fresh Redis backup holding the current data"
else
    fail "backup.sh wrote no fresh Redis backup with the current data: ${backup_output}"
fi
cli JSON.SET store:after '$' '{"saved":false}' >/dev/null

restore_output="$(echo y | "${SCRIPTS}/restore.sh" redis 2>&1)" || fail "restore.sh redis exited non-zero: ${restore_output}"
assert_restored "after the restore"

if grep -q "Keys: 1" <<<"$restore_output"; then
    pass "restore.sh prints the key count"
else
    fail "restore.sh did not print the key count: ${restore_output}"
fi
if [[ "$(cli CONFIG GET appendonly | tail -1)" == "yes" ]]; then
    pass "append-only persistence is still on after the restore"
else
    fail "append-only persistence is off after the restore"
fi
if [[ "$(docker exec "$CONTAINER" redis-cli PING 2>&1)" != "PONG" ]]; then
    pass "Redis still requires its password after the restore"
else
    fail "Redis answers without a password after the restore"
fi

# ── Survives a restart ────────────────────────────────────────────────────────
docker restart "$CONTAINER" >/dev/null
wait_ready || fail "Redis never became ready after the restart"
assert_restored "after a container restart"

# ── Previous AOF kept ─────────────────────────────────────────────────────────
if in_volume 'ls -d /data/appendonlydir.pre-restore-* >/dev/null'; then
    pass "previous AOF directory was moved aside"
else
    fail "no moved-aside AOF directory in the volume"
fi

echo
if [[ "$failures" -eq 0 ]]; then
    echo "All Redis backup/restore checks passed"
else
    echo "${failures} Redis backup/restore check(s) failed"
    exit 1
fi
