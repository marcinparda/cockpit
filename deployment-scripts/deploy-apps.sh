#!/bin/bash

# Required environment variables: GITHUB_TOKEN, GITHUB_ACTOR
set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

if [[ -z "$GITHUB_TOKEN" || -z "$GITHUB_ACTOR" ]]; then
  echo -e "${RED}Error: GITHUB_TOKEN and GITHUB_ACTOR must be set.${NC}"
  exit 1
fi

OWNER="${OWNER:-marcinparda}"
REPO="${REPO:-cockpit}"
# Hard RAM cap for each static nginx frontend, also used by the rollback run.
FRONTEND_MEMORY="32m"

# Source maps stay off the public sites (nginx answers 404 for *.map); Alloy's Faro receiver reads them from here to
# show readable stack traces (docs/deployment/OBSERVABILITY.md). File names carry a content hash, so the maps of
# several versions sit side by side; maps older than 30 days are removed.
SOURCEMAPS_DIR="${SOURCEMAPS_DIR:-$HOME/sourcemaps}"
SOURCEMAP_APPS=" login cockpit cv store habits meeple year-goals "

copy_sourcemaps() {
  local app="$1" container="$2" tmp
  [[ "$SOURCEMAP_APPS" == *" $app "* ]] || return 0
  tmp=$(mktemp -d)
  mkdir -p "$SOURCEMAPS_DIR/$app/assets"
  if docker cp "$container:/usr/share/nginx/html/assets/." "$tmp" 2>/dev/null; then
    find "$tmp" -name '*.map' -exec cp {} "$SOURCEMAPS_DIR/$app/assets/" \; || true
  fi
  rm -rf "$tmp"
  find "$SOURCEMAPS_DIR/$app" -name '*.map' -mtime +30 -delete 2>/dev/null || true
}

echo -e "${YELLOW}Logging in to GitHub Container Registry...${NC}"
echo "$GITHUB_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin

declare -A apps=(
  [login]="4202"
  [cockpit]="4203"
  [cv]="4204"
  [store]="4205"
  [storybook]="4207"
  [habits]="4208"
  [meeple]="4209"
  [year-goals]="4210"
  [parda-me]="4200"
)

for app in "${!apps[@]}"; do
  port="${apps[$app]}"
  image="ghcr.io/$OWNER/$REPO-$app:latest"
  container="$app"

  echo -e "${YELLOW}Tagging current image as previous for rollback ($app)...${NC}"
  docker tag "$image" "ghcr.io/$OWNER/$REPO-$app:previous" 2>/dev/null || true

  echo -e "${YELLOW}Pulling latest image for $container...${NC}"
  docker pull "$image"

  echo -e "${YELLOW}Stopping existing container $container...${NC}"
  docker stop "$container" 2>/dev/null || true
  docker rm "$container" 2>/dev/null || true

  echo -e "${YELLOW}Starting $container on port $port:80...${NC}"
  docker run -d \
    --name "$container" \
    --memory "$FRONTEND_MEMORY" \
    --restart unless-stopped \
    -p "$port:80" \
    "$image"

  echo -e "${YELLOW}Health check for $container...${NC}"
  healthy=false
  for i in $(seq 1 30); do
    if curl -sf "http://localhost:$port/" > /dev/null 2>&1; then
      echo -e "${GREEN}$container is healthy${NC}"
      healthy=true
      copy_sourcemaps "$app" "$container"
      break
    fi
    sleep 3
  done

  if [ "$healthy" = false ]; then
    echo -e "${RED}$container failed health check, rolling back...${NC}"
    docker rm -f "$container" 2>/dev/null || true
    docker run -d \
      --name "$container" \
      --memory "$FRONTEND_MEMORY" \
      --restart unless-stopped \
      -p "$port:80" \
      "ghcr.io/$OWNER/$REPO-$app:previous" || true
    exit 1
  fi
done

docker image prune -a -f

echo -e "${GREEN}All app deployments completed successfully${NC}"
