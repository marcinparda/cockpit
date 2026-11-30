#!/bin/bash
# Restore a specific service from the latest backup
# Usage: ./restore.sh <service>
# Services: postgres, redis, vikunja-db, vikunja-files, brain

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-${HOME}/backups}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

usage() {
    echo -e "Usage: $0 <service>"
    echo -e "Services: postgres, redis, vikunja-db, vikunja-files, brain"
    exit 1
}

[[ $# -lt 1 ]] && usage

latest() { ls -t "${BACKUP_DIR}"/$1 2>/dev/null | head -1; }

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
        FILE=$(latest "redis_*.rdb.gz")
        [[ -z "$FILE" ]] && { echo -e "${RED}No Redis backup found${NC}"; exit 1; }
        : "${REDIS_PASSWORD:?REDIS_PASSWORD must be set}"
        echo -e "${YELLOW}Restoring Redis from: $(basename "$FILE")${NC}"
        echo -e "${RED}WARNING: This will overwrite the current Redis data!${NC}"
        read -p "Continue? [y/N] " -r && [[ $REPLY =~ ^[Yy]$ ]] || exit 0
        # Volume and pinned image come from the container deploy-api.sh started.
        VOLUME=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' cockpit_redis_prod)
        IMAGE=$(docker inspect -f '{{.Config.Image}}' cockpit_redis_prod)
        # `docker stop` holds against --restart always; SHUTDOWN from inside would be undone.
        docker stop cockpit_redis_prod >/dev/null
        # With appendonly on, Redis loads only the AOF; with no AOF it starts empty and never
        # reads dump.rdb. So move the AOF aside (kept for undo) and put the backup in as dump.rdb.
        gunzip -c "$FILE" | docker run -i --rm -v "${VOLUME}:/data" --entrypoint sh "$IMAGE" -c "
            set -e
            if [ -d /data/appendonlydir ]; then mv /data/appendonlydir /data/appendonlydir.pre-restore-$(date +%Y-%m-%d_%H%M%S); fi
            cat > /data/dump.rdb
            chown -R redis:redis /data"
        # Load dump.rdb in a throwaway Redis with appendonly off, then turn it on: Redis writes
        # a fresh AOF from the loaded data (the documented RDB → AOF switch).
        LOADER=cockpit_redis_restore
        docker rm -f "$LOADER" >/dev/null 2>&1 || true
        docker run -d --name "$LOADER" -v "${VOLUME}:/data" "$IMAGE" redis-server --appendonly no >/dev/null
        loader_cli() { docker exec "$LOADER" redis-cli "$@"; }
        redis_cli() { docker exec cockpit_redis_prod redis-cli -a "${REDIS_PASSWORD}" --no-auth-warning "$@"; }
        loader_up() { [[ "$(loader_cli PING 2>/dev/null)" == "PONG" ]]; }
        aof_written() {
            local info
            info=$(loader_cli INFO persistence | tr -d '\r')
            grep -q '^aof_enabled:1' <<<"$info" &&
                grep -q '^aof_rewrite_in_progress:0' <<<"$info" &&
                grep -q '^aof_rewrite_scheduled:0' <<<"$info"
        }
        redis_up() { [[ "$(redis_cli PING 2>/dev/null)" == "PONG" ]]; }
        wait_for() {  # wait_for <container> <check>; up to 60s, exits on timeout
            for _ in $(seq 1 60); do
                "$2" && return 0
                sleep 1
            done
            echo -e "${RED}${1} did not get ready during the Redis restore${NC}"
            docker logs --tail=20 "$1" 2>&1 || true
            exit 1
        }
        wait_for "$LOADER" loader_up
        loader_cli CONFIG SET appendonly yes >/dev/null
        wait_for "$LOADER" aof_written
        docker stop "$LOADER" >/dev/null
        docker rm "$LOADER" >/dev/null
        docker start cockpit_redis_prod >/dev/null
        wait_for cockpit_redis_prod redis_up
        echo -e "${GREEN}Redis restored. Keys: $(redis_cli DBSIZE)${NC}"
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
    *)
        usage
        ;;
esac
