#!/usr/bin/env bash
# `make demo-record`: boots the stack from fresh volumes, drives the three scenarios (payment accepted,
# payment declined, hold expired) in a browser and writes media/recording.webm and media/*.png. Needs
# Docker and Node. Tears the stack down at the end.
set -euo pipefail
cd "$(dirname "$0")"

(cd frontend && npm ci --silent && npx --no-install playwright install chromium)

docker compose down --volumes --remove-orphans
trap 'docker compose down --volumes --remove-orphans' EXIT
docker compose up --build --wait --detach

rm -f media/*.png media/recording.webm
(cd frontend && npm run --silent record)
ls media/recording.webm media/*.png
