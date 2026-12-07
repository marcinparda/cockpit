#!/usr/bin/env bash
# Installs the cloudflared release named by CLOUDFLARED_VERSION into the directory given as $1,
# after checking the binary against CLOUDFLARED_SHA256. Both come from action.yml.
set -euo pipefail

: "${CLOUDFLARED_VERSION:?CLOUDFLARED_VERSION is not set}"
: "${CLOUDFLARED_SHA256:?CLOUDFLARED_SHA256 is not set}"
install_dir="${1:?usage: install.sh <install-dir>}"

os="$(uname -s)"
arch="$(uname -m)"
if [[ "$os" != "Linux" || "$arch" != "x86_64" ]]; then
  echo "setup-cloudflared supports only Linux x86_64 runners, not $os $arch" >&2
  exit 1
fi

mkdir -p "$install_dir"
binary="$install_dir/cloudflared"
url="https://github.com/cloudflare/cloudflared/releases/download/$CLOUDFLARED_VERSION/cloudflared-linux-amd64"

curl --fail --silent --show-error --location --retry 3 --output "$binary.download" "$url"
if ! echo "$CLOUDFLARED_SHA256  $binary.download" | sha256sum --check --quiet; then
  echo "cloudflared $CLOUDFLARED_VERSION: SHA256 mismatch, expected $CLOUDFLARED_SHA256" >&2
  rm -f "$binary.download"
  exit 1
fi

mv "$binary.download" "$binary"
chmod +x "$binary"
if [[ -n "${GITHUB_PATH:-}" ]]; then
  echo "$install_dir" >>"$GITHUB_PATH"
fi
"$binary" --version
