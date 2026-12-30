#!/bin/bash

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

REGISTRY="ghcr.io"
OWNER="marcinparda"
REPO="cockpit"
IMAGE_NAME="${REGISTRY}/${OWNER}/${REPO}"
REDIS_IMAGE="redis:8.12-alpine"
POSTGRES_IMAGE="postgres:15.20-alpine"

echo -e "${GREEN}Starting Cockpit API deployment...${NC}"

required_vars=(
    "GITHUB_TOKEN"
    "GITHUB_ACTOR"
    "DB_USER"
    "DB_PASSWORD"
    "DB_HOST"
    "DB_NAME"
    "DB_PORT"
    "CORS_ORIGINS"
    "JWT_SECRET_KEY"
    "JWT_ALGORITHM"
    "JWT_EXPIRE_HOURS"
    "BCRYPT_ROUNDS"
    "COOKIE_DOMAIN"
    "REDIS_PASSWORD"
    "VIKUNJA_USERNAME"
    "VIKUNJA_PASSWORD"
    "ACTUAL_HTTP_API_KEY"
    "ACTUAL_BUDGET_SYNC_ID"
    "SERPER_API_KEY"
    "BRAIN_NOTES_PATH"
    "OAUTH_SERVER_URL"
    "VAPID_PRIVATE_KEY"
    "VAPID_PUBLIC_KEY"
)

echo -e "${YELLOW}Checking environment variables...${NC}"
for var in "${required_vars[@]}"; do
    if [[ -z "${!var}" ]]; then
        echo -e "${RED}Error: Required environment variable $var is not set${NC}"
        exit 1
    fi
done
echo -e "${GREEN}All environment variables are set${NC}"

# The Meeple Narrator's recordings: outside the container, so a redeploy keeps them, and in the backup.
MEEPLE_RECORDINGS_PATH="${MEEPLE_RECORDINGS_PATH:-${HOME}/meeple/recordings}"

echo -e "${YELLOW}Logging into GitHub Container Registry...${NC}"
echo "${GITHUB_TOKEN}" | docker login ${REGISTRY} -u ${GITHUB_ACTOR} --password-stdin

echo -e "${YELLOW}Tagging current image as :previous...${NC}"
docker tag ${IMAGE_NAME}:latest ${IMAGE_NAME}:previous 2>/dev/null \
    && echo -e "${GREEN}Previous image tagged for rollback${NC}" \
    || echo -e "${YELLOW}No existing image to tag (first deploy)${NC}"

echo -e "${YELLOW}Pulling API image...${NC}"
docker pull ${IMAGE_NAME}:latest
echo -e "${GREEN}Image pulled${NC}"

echo -e "${YELLOW}Preparing the Meeple recordings folder (${MEEPLE_RECORDINGS_PATH})...${NC}"
mkdir -p "${MEEPLE_RECORDINGS_PATH}"
docker run --rm --user root -v "${MEEPLE_RECORDINGS_PATH}:/recordings" --entrypoint chown \
  "${IMAGE_NAME}:latest" -R cockpit:cockpit /recordings
echo -e "${GREEN}Recordings folder ready${NC}"

echo -e "${YELLOW}Stopping existing containers...${NC}"
for container in cockpit_api_prod cockpit_redis_prod cockpit_db_prod; do
    docker rm -f "$container" 2>/dev/null || true
done

echo -e "${YELLOW}Creating Docker network...${NC}"
docker network create cockpit_network_prod 2>/dev/null || echo "Network already exists"

echo -e "${YELLOW}Ensuring production volumes exist...${NC}"
docker volume create cockpit-api_cockpit_postgres_data_prod 2>/dev/null || true
docker volume create cockpit-api_cockpit_redis_data_prod 2>/dev/null || true

# Redis runs as the `redis` user, but the volume was written by root-run redis-stack.
# The image entrypoint only fixes ownership when /data holds nothing but *.rdb and
# appendonlydir, so give the volume to `redis` explicitly. Idempotent.
docker run --rm -v cockpit-api_cockpit_redis_data_prod:/data --entrypoint chown "${REDIS_IMAGE}" -R redis:redis /data

echo -e "${YELLOW}Starting Redis container...${NC}"
docker run -d \
  --name cockpit_redis_prod \
  --memory 128m \
  --network cockpit_network_prod \
  --restart always \
  -v cockpit-api_cockpit_redis_data_prod:/data \
  "${REDIS_IMAGE}" \
  redis-server --appendonly yes --requirepass "${REDIS_PASSWORD}"

echo -e "${YELLOW}Starting PostgreSQL container...${NC}"
docker run -d \
  --name cockpit_db_prod \
  --memory 192m \
  --network cockpit_network_prod \
  --restart always \
  -e POSTGRES_USER="${DB_USER}" \
  -e POSTGRES_PASSWORD="${DB_PASSWORD}" \
  -e POSTGRES_DB="${DB_NAME}" \
  -v cockpit-api_cockpit_postgres_data_prod:/var/lib/postgresql/data \
  --health-cmd="pg_isready -U ${DB_USER} -d ${DB_NAME}" \
  --health-interval=10s \
  --health-timeout=5s \
  --health-retries=5 \
  "${POSTGRES_IMAGE}"

echo -e "${YELLOW}Waiting for database to be ready...${NC}"
while ! docker exec cockpit_db_prod pg_isready -U "${DB_USER}" -d "${DB_NAME}" >/dev/null 2>&1; do
  echo -e "${YELLOW}Database not ready yet, waiting...${NC}"
  sleep 2
done
echo -e "${GREEN}Database is ready${NC}"

echo -e "${YELLOW}Starting API container...${NC}"
docker run -d \
  --name cockpit_api_prod \
  --memory 384m \
  --network cockpit_network_prod \
  --restart always \
  -p 8000:8000 \
  -e DB_USER="${DB_USER}" \
  -e DB_PASSWORD="${DB_PASSWORD}" \
  -e DB_HOST="cockpit_db_prod" \
  -e DB_NAME="${DB_NAME}" \
  -e DB_PORT="${DB_PORT}" \
  -e CORS_ORIGINS="${CORS_ORIGINS}" \
  -e JWT_SECRET_KEY="${JWT_SECRET_KEY}" \
  -e JWT_ALGORITHM="${JWT_ALGORITHM}" \
  -e JWT_EXPIRE_HOURS="${JWT_EXPIRE_HOURS}" \
  -e BCRYPT_ROUNDS="${BCRYPT_ROUNDS}" \
  -e COOKIE_DOMAIN="${COOKIE_DOMAIN}" \
  -e COOKIE_SECURE=True \
  -e ENVIRONMENT=production \
  -e OTEL_EXPORTER_OTLP_ENDPOINT="http://alloy:4318" \
  -e REDIS_STORE_URL="redis://:${REDIS_PASSWORD}@cockpit_redis_prod:6379" \
  -e VIKUNJA_BASE_URL="http://vikunja:3456/api/v1" \
  -e VIKUNJA_USERNAME="${VIKUNJA_USERNAME}" \
  -e VIKUNJA_PASSWORD="${VIKUNJA_PASSWORD}" \
  -e ACTUAL_HTTP_API_URL="http://actual-http-api:5007" \
  -e ACTUAL_HTTP_API_KEY="${ACTUAL_HTTP_API_KEY}" \
  -e ACTUAL_BUDGET_SYNC_ID="${ACTUAL_BUDGET_SYNC_ID}" \
  -e SERPER_API_KEY="${SERPER_API_KEY}" \
  -e LANGFUSE_PUBLIC_KEY="${LANGFUSE_PUBLIC_KEY:-}" \
  -e LANGFUSE_SECRET_KEY="${LANGFUSE_SECRET_KEY:-}" \
  -e LANGFUSE_HOST="${LANGFUSE_HOST:-}" \
  -e SMTP_HOST="${SMTP_HOST:-}" \
  -e SMTP_PORT="${SMTP_PORT:-587}" \
  -e SMTP_USERNAME="${SMTP_USERNAME:-}" \
  -e SMTP_PASSWORD="${SMTP_PASSWORD:-}" \
  -e SMTP_FROM="${SMTP_FROM:-}" \
  -e BRAIN_NOTES_PATH="${BRAIN_NOTES_PATH}" \
  -e BRAIN_GIT_REMOTE="${BRAIN_GIT_REMOTE}" \
  -e MEEPLE_RECORDINGS_PATH="${MEEPLE_RECORDINGS_PATH}" \
  -e OAUTH_SERVER_URL="${OAUTH_SERVER_URL}" \
  -e VAPID_PRIVATE_KEY="${VAPID_PRIVATE_KEY}" \
  -e VAPID_PUBLIC_KEY="${VAPID_PUBLIC_KEY}" \
  -e VAPID_CONTACT="${VAPID_CONTACT:-mailto:admin@parda.me}" \
  -e TILE_URLS='{"syncthing":"https://syncthing.parda.me/","twodo":"https://twodo.parda.me","actual-budget":"https://budget.parda.me","cv":"https://cv.parda.me","redis-store":"https://store.parda.me","habits":"https://habits.parda.me","meeple":"https://meeple.parda.me","year-goals":"https://year-goals.parda.me","storybook":"https://storybook.parda.me"}' \
  -v "${BRAIN_NOTES_PATH}:${BRAIN_NOTES_PATH}" \
  -v "${MEEPLE_RECORDINGS_PATH}:${MEEPLE_RECORDINGS_PATH}" \
  ${IMAGE_NAME}:latest

echo -e "${YELLOW}Connecting to external networks...${NC}"
docker network connect vikunja_default cockpit_api_prod 2>/dev/null || true
docker network connect actual_network cockpit_api_prod 2>/dev/null || true
# Alloy takes the API's metrics; without the network the exports fail quietly in the background.
docker network connect observability_default cockpit_api_prod 2>/dev/null || true
echo -e "${GREEN}Connected to external networks${NC}"

echo -e "${YELLOW}Waiting for API to be ready...${NC}"
for i in $(seq 1 30); do
    if curl -sf http://localhost:8000/health >/dev/null 2>&1; then
        echo -e "${GREEN}API health check passed (attempt $i)${NC}"
        break
    fi
    if [ "$i" -eq 30 ]; then
        echo -e "${RED}API failed to become healthy after 90 seconds${NC}"
        docker logs --tail=30 cockpit_api_prod 2>/dev/null || true
        exit 1
    fi
    echo -e "${YELLOW}Waiting for API... attempt $i/30${NC}"
    sleep 3
done

echo -e "${YELLOW}Verifying core containers are up...${NC}"
failed=0
for container in cockpit_api_prod cockpit_db_prod cockpit_redis_prod; do
    if docker ps --filter "name=${container}" --filter "status=running" | grep -q "${container}"; then
        echo -e "${GREEN}${container} is running${NC}"
    else
        echo -e "${RED}${container} is not running${NC}"
        docker logs --tail=20 "${container}" 2>/dev/null || true
        failed=1
    fi
done
[ "$failed" -eq 1 ] && exit 1

docker image prune -f || true

echo -e "${GREEN}API deployment completed successfully!${NC}"
echo -e "${GREEN}API available at: http://localhost:8000${NC}"
