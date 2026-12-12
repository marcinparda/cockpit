#!/usr/bin/env bash
# Builds parda.me from the fixture content and serves it with the production nginx config, the way
# the container serves it on the Pi. Playwright's webServer runs this; SIGTERM stops nginx.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
app="$here/../parda-me"
site="$(cd "$here/../.." && pwd)/dist/apps/parda-me-e2e-site"

# `react-router build` directly, not `nx build`: Nx would cache it without the env vars.
(cd "$app" && PARDA_ME_CONTENT_DIR="$here/fixtures/content" PARDA_ME_BUILD_DIR="$site" \
  npx react-router build)

docker rm -f parda-me-e2e >/dev/null 2>&1 || true
exec docker run --rm --name parda-me-e2e -p 4300:80 \
  -v "$site/client:/usr/share/nginx/html:ro" \
  -v "$app/nginx/parda-me.conf:/etc/nginx/conf.d/default.conf:ro" \
  nginx:1.30-alpine
