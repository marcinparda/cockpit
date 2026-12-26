#!/usr/bin/env bash
# `make demo-record`: boots the stack from fresh volumes, drives the three scenarios (payment accepted,
# payment declined, hold expired) in a browser and writes media/recording.webm and media/*.png. and an animated media/recording.gif of it (GitHub shows a GIF inline). Needs
# Docker, Node and ffmpeg. Tears the stack down at the end.
set -euo pipefail
cd "$(dirname "$0")"

command -v ffmpeg >/dev/null || { echo "ffmpeg is needed to make the GIF" >&2; exit 1; }

(cd frontend && npm ci --silent && npx --no-install playwright install chromium)

docker compose down --volumes --remove-orphans
trap 'docker compose down --volumes --remove-orphans' EXIT
docker compose up --build --wait --detach

rm -f media/*.png media/recording.*
(cd frontend && npm run --silent record)
ffmpeg -v error -y -i media/recording.webm -vf "fps=8,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" media/recording.gif
ls media/recording.webm media/recording.gif media/*.png
