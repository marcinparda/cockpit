#!/usr/bin/env bash
# Writes the SSH client files for the Raspberry Pi into the directory given as $1: the private
# key from PI_SSH_KEY and a config whose `Host $PI_HOST` block logs in as PI_USER through the
# Cloudflare tunnel and accepts only the host key pinned in ./known_hosts. All three come from
# action.yml.
set -euo pipefail

: "${PI_HOST:?PI_HOST is not set}"
: "${PI_USER:?PI_USER is not set}"
: "${PI_SSH_KEY:?PI_SSH_KEY is not set}"
ssh_dir="${1:?usage: write-ssh-config.sh <ssh-dir>}"
known_hosts="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/known_hosts"

mkdir -p "$ssh_dir"
chmod 700 "$ssh_dir"
ssh_dir="$(cd "$ssh_dir" && pwd)"

umask 077
printf '%s\n' "$PI_SSH_KEY" >"$ssh_dir/id_ed25519"
# HostKeyAlias makes ssh look the key up as `raspberry-pi`, so the committed known_hosts
# never names the tunnel domain, which stays a secret.
cat >"$ssh_dir/config" <<EOF
Host $PI_HOST
  User $PI_USER
  IdentityFile "$ssh_dir/id_ed25519"
  ProxyCommand cloudflared access ssh --hostname %h
  HostKeyAlias raspberry-pi
  UserKnownHostsFile "$known_hosts"
  StrictHostKeyChecking yes
  ServerAliveInterval 30
  ServerAliveCountMax 5
EOF
chmod 600 "$ssh_dir/id_ed25519" "$ssh_dir/config"
