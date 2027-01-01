#!/usr/bin/env bash
# Runs a deploy script on the Pi and waits for its exit code.
#
# Inputs, all from the environment:
#   PI_HOST           ssh Host of the Pi (setup-pi-ssh wrote its config)
#   PI_SCRIPT         the deploy script, relative to the Pi user's home
#   PI_VARIABLES      names of the variables to export to the script (spaces or newlines);
#                     each name's value is read from this process's own environment
#   PI_POLL_INTERVAL  seconds between polls (default 10)
#   PI_TIMEOUT        seconds to wait in all, lock wait included (default 1800)
#   PI_START_GRACE    seconds the Pi gets to start the deploy before it counts as failed (default 30)
#
# On the Pi everything of a run lives in ~/.deploy as <run id>.{env,state,log,exit}; the lock is
# ~/.deploy/lock. The Pi side runs in the background (nohup), so it outlives a dropped SSH
# connection; this side only polls it.
set -euo pipefail
umask 077

: "${PI_HOST:?}" "${PI_SCRIPT:?}"
interval=${PI_POLL_INTERVAL:-10}
timeout=${PI_TIMEOUT:-1800}
run_id="${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$$-$RANDOM"
[[ $run_id =~ ^[A-Za-z0-9._-]+$ ]] || { echo "Invalid run id: $run_id" >&2; exit 1; }
start_grace=${PI_START_GRACE:-30} # seconds the Pi gets to write the run's state file after launch
dir='.deploy' # relative to the Pi user's home
# A hung tunnel must not block a call past the wait: every ssh and scp gives up on its own.
ssh_opts=(-o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=4)

env_file=$(mktemp)
launched=false
finished=false

cleanup() {
  rm -f "$env_file"
  if [ "$finished" = true ]; then
    ssh "${ssh_opts[@]}" "$PI_HOST" "rm -f $dir/$run_id.env $dir/$run_id.sh $dir/$run_id.state $dir/$run_id.log $dir/$run_id.exit" >/dev/null 2>&1 || true
  elif [ "$launched" = false ]; then
    ssh "${ssh_opts[@]}" "$PI_HOST" "rm -f $dir/$run_id.env $dir/$run_id.sh" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

# The env file: one `export NAME=<value quoted for the Pi's shell>` per variable. %q quotes any
# value, newlines included.
for name in ${PI_VARIABLES:-}; do
  if ! [[ $name =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
    echo "Invalid variable name: $name" >&2
    exit 1
  fi
  if [ -z "${!name+x}" ]; then
    echo "Variable $name is not set in the step's env" >&2
    exit 1
  fi
  printf 'export %s=%q\n' "$name" "${!name}" >>"$env_file"
done

# 700 on the directory, 600 on the file: copied files keep the source's mode.
ssh "${ssh_opts[@]}" "$PI_HOST" "umask 077; mkdir -p ~/$dir; chmod 700 ~/$dir; find ~/$dir -type f ! -name lock -mtime +2 -delete"
scp -q "${ssh_opts[@]}" "$env_file" "$PI_HOST:$dir/$run_id.env"
rm -f "$env_file"

# Detached (nohup), so the deploy outlives a dropped SSH connection: pi-side.sh waits for the
# lock, runs the script and records its exit code.
scp -q "${ssh_opts[@]}" "$(dirname "${BASH_SOURCE[0]}")/pi-side.sh" "$PI_HOST:$dir/$run_id.sh"
ssh "${ssh_opts[@]}" "$PI_HOST" "nohup bash $dir/$run_id.sh $run_id $(printf %q "$PI_SCRIPT") </dev/null >/dev/null 2>&1 &"
launched=true
echo "Deploy launched (run $run_id)"

state=unreachable
last_known=unreachable
while [ "$SECONDS" -lt "$timeout" ]; do
  # The Pi answers done:<exit code>, running or waiting; no answer means unreachable, and the wait goes on.
  state=$(ssh "${ssh_opts[@]}" "$PI_HOST" \
    "if [ -f $dir/$run_id.exit ]; then echo done:\$(cat $dir/$run_id.exit); else cat $dir/$run_id.state 2>/dev/null || echo missing; fi" 2>/dev/null) || state=unreachable
  echo "[${SECONDS}s] $state"
  case "$state" in waiting | running) last_known=$state ;; esac
  if [ "$state" = missing ] && [ "$SECONDS" -ge "$start_grace" ]; then
    echo "The deploy never started on the Pi: no state file after ${start_grace}s" >&2
    finished=true
    exit 1
  fi
  case "$state" in
    done:0)
      finished=true
      echo "Deploy succeeded"
      exit 0
      ;;
    done:*)
      finished=true
      echo "Deploy failed (exit ${state#done:}) — last 50 lines of log:"
      ssh "${ssh_opts[@]}" "$PI_HOST" "tail -n 50 $dir/$run_id.log" 2>/dev/null || true
      exit 1
      ;;
  esac
  sleep "$interval"
done

case "$last_known" in
  waiting) echo "Timed out after ${timeout}s: the deploy was still waiting for the lock" >&2 ;;
  running) echo "Timed out after ${timeout}s: the deploy was still running" >&2 ;;
  *) echo "Timed out after ${timeout}s: the Pi did not answer (last known state: $last_known)" >&2 ;;
esac
exit 1
