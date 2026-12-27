#!/bin/bash
# Restore a specific service from the latest backup
# Usage: ./restore.sh <service>
# Services: postgres, redis, vikunja-db, vikunja-files, brain, meeple-recordings

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-${HOME}/backups}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

usage() {
    echo -e "Usage: $0 <service>"
    echo -e "Services: postgres, redis, vikunja-db, vikunja-files, brain, meeple-recordings"
    exit 1
}

[[ $# -lt 1 ]] && usage

# $1 is a glob (e.g. "postgres_*.sql.gz"): it must stay unquoted so the shell expands it.
# shellcheck disable=SC2086,SC2012
latest() { ls -t "${BACKUP_DIR}"/$1 2>/dev/null | head -1; }

REDIS=cockpit_redis_prod
REDIS_LOADER=cockpit_redis_restore

redis_cli() { docker exec "$REDIS" redis-cli -a "${REDIS_PASSWORD}" --no-auth-warning "$@"; }
loader_cli() { docker exec "$REDIS_LOADER" redis-cli "$@"; }
redis_up() { [[ "$(redis_cli PING 2>/dev/null)" == "PONG" ]]; }
loader_up() { [[ "$(loader_cli PING 2>/dev/null)" == "PONG" ]]; }

# True once the loader has append-only on and has finished (successfully) writing its first AOF.
loader_aof_written() {
    local info
    info=$(loader_cli INFO persistence | tr -d '\r')
    grep -q '^aof_enabled:1$' <<<"$info" &&
        grep -q '^aof_rewrite_in_progress:0$' <<<"$info" &&
        grep -q '^aof_rewrite_scheduled:0$' <<<"$info" &&
        grep -q '^aof_last_bgrewrite_status:ok$' <<<"$info" &&
        grep -q '^aof_rewrites:[1-9]' <<<"$info"
}

wait_for() {  # wait_for <container> <check>; up to 60s, returns 1 on timeout
    for _ in $(seq 1 60); do
        "$2" && return 0
        sleep 1
    done
    echo -e "${RED}${1} did not get ready during the Redis restore${NC}"
    docker logs --tail=20 "$1" 2>&1 || true
    return 1
}

in_redis_volume() {  # in_redis_volume <shell command> [stdin]; runs it as root with the volume at /data
    docker run -i --rm -v "${REDIS_VOLUME}:/data" --entrypoint sh "$REDIS_IMAGE" -c "set -e; $1"
}

# On failure after Redis was stopped: drop the loader, put the previous AOF back and start Redis,
# so a failed restore leaves the data as it was.
redis_restore_rollback() {
    docker rm -f "$REDIS_LOADER" >/dev/null 2>&1 || true
    [[ "$REDIS_RESTORED" == "yes" ]] && return
    echo -e "${RED}Redis restore failed; putting the previous data back${NC}"
    in_redis_volume "if [ -d /data/${REDIS_AOF_ASIDE} ]; then rm -rf /data/appendonlydir; mv /data/${REDIS_AOF_ASIDE} /data/appendonlydir; fi; chown -R redis:redis /data" </dev/null || true
    docker start "$REDIS" >/dev/null || true
}

restore_redis() {
    local file
    file=$(latest "redis_*.rdb.gz")
    [[ -z "$file" ]] && { echo -e "${RED}No Redis backup found${NC}"; exit 1; }
    : "${REDIS_PASSWORD:?REDIS_PASSWORD must be set}"
    echo -e "${YELLOW}Restoring Redis from: $(basename "$file")${NC}"
    echo -e "${RED}WARNING: This will overwrite the current Redis data!${NC}"
    read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0

    # Volume and pinned image come from the container deploy-api.sh started.
    REDIS_VOLUME=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$REDIS")
    REDIS_IMAGE=$(docker inspect -f '{{.Config.Image}}' "$REDIS")
    REDIS_AOF_ASIDE="appendonlydir.pre-restore-$(date +%Y-%m-%d_%H%M%S)"
    REDIS_RESTORED=no
    trap redis_restore_rollback EXIT

    # `docker stop` holds against --restart always; SHUTDOWN from inside would be undone.
    docker stop "$REDIS" >/dev/null
    # With appendonly on, Redis loads only the AOF; with no AOF it starts empty and never
    # reads dump.rdb. So move the AOF aside (kept for undo) and put the backup in as dump.rdb.
    gunzip -c "$file" | in_redis_volume "
        if [ -d /data/appendonlydir ]; then mv /data/appendonlydir /data/${REDIS_AOF_ASIDE}; fi
        cat > /data/dump.rdb
        chown -R redis:redis /data"
    # Load dump.rdb in a throwaway Redis with appendonly off, then turn it on: Redis writes
    # a fresh AOF from the loaded data (the documented RDB -> AOF switch). It has no password
    # but publishes no port and lives only for the rewrite.
    docker rm -f "$REDIS_LOADER" >/dev/null 2>&1 || true
    docker run -d --name "$REDIS_LOADER" -v "${REDIS_VOLUME}:/data" "$REDIS_IMAGE" redis-server --appendonly no >/dev/null
    wait_for "$REDIS_LOADER" loader_up
    loader_cli CONFIG SET appendonly yes >/dev/null
    wait_for "$REDIS_LOADER" loader_aof_written
    docker stop "$REDIS_LOADER" >/dev/null
    docker rm "$REDIS_LOADER" >/dev/null

    docker start "$REDIS" >/dev/null
    wait_for "$REDIS" redis_up
    REDIS_RESTORED=yes
    echo -e "${GREEN}Redis restored. Keys: $(redis_cli DBSIZE)${NC}"
    echo -e "${YELLOW}Previous AOF kept in the volume as ${REDIS_AOF_ASIDE}${NC}"
}

case "$1" in
    postgres)
        FILE=$(latest "postgres_*.sql.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No PostgreSQL backup found${NC}"; exit 1; }
        echo -e "${YELLOW}Restoring PostgreSQL from: $(basename "$FILE")${NC}"
        echo -e "${RED}WARNING: This will overwrite the current database!${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        gunzip -c "$FILE" | docker exec -i cockpit_db_prod psql -U "${DB_USER:-cockpit}"
        echo -e "${GREEN}PostgreSQL restored${NC}"
        ;;
    redis)
        restore_redis
        ;;
    vikunja-db)
        FILE=$(latest "vikunja_db_*.sql.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No Vikunja DB backup found${NC}"; exit 1; }
        echo -e "${YELLOW}Restoring Vikunja MariaDB from: $(basename "$FILE")${NC}"
        echo -e "${RED}WARNING: This will overwrite the Vikunja database!${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        gunzip -c "$FILE" | docker exec -i vikunja-db mysql -u "${VIKUNJA_DB_USER:-vikunja}" -p"${VIKUNJA_DB_PASSWORD}" "${VIKUNJA_DB_NAME:-vikunja}"
        echo -e "${GREEN}Vikunja MariaDB restored${NC}"
        ;;
    vikunja-files)
        FILE=$(latest "vikunja_files_*.tar.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No Vikunja files backup found${NC}"; exit 1; }
        echo -e "${YELLOW}Restoring Vikunja files from: $(basename "$FILE")${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        tar xzf "$FILE" -C "${HOME}/vikunja"
        echo -e "${GREEN}Vikunja files restored${NC}"
        ;;
    brain)
        FILE=$(latest "brain_notes_*.tar.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No Brain notes backup found${NC}"; exit 1; }
        echo -e "${YELLOW}Restoring Brain notes from: $(basename "$FILE")${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        tar xzf "$FILE" -C "$(dirname "${BRAIN_NOTES_PATH}")"
        echo -e "${GREEN}Brain notes restored${NC}"
        ;;
    meeple-recordings)
        MEEPLE_RECORDINGS_PATH="${MEEPLE_RECORDINGS_PATH:-${HOME}/meeple/recordings}"
        FILE=$(latest "meeple_recordings_*.tar.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No Meeple recordings backup found${NC}"; exit 1; }
        echo -e "${YELLOW}Restoring Meeple recordings from: $(basename "$FILE")${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        mkdir -p "$(dirname "${MEEPLE_RECORDINGS_PATH}")"
        tar xzf "$FILE" -C "$(dirname "${MEEPLE_RECORDINGS_PATH}")"
        echo -e "${GREEN}Meeple recordings restored${NC}"
        ;;
    *)
        usage
        ;;
esac
