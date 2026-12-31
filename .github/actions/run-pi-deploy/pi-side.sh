#!/usr/bin/env bash
# The Pi's side of run-pi-deploy: waits for the lock, runs the deploy script with the run's env
# file, records the exit code. Started detached by run-pi-deploy.sh, with the run id and the
# deploy script's path (relative to the home directory) as arguments.
set -u
run_id=$1
script=$HOME/$2
d=$HOME/.deploy

trap 'exit 143' TERM INT HUP
trap 'rm -f "$d/$run_id.env" "$d/$run_id.sh"' EXIT
echo waiting >"$d/$run_id.state"
exec 9>"$d/lock"
flock 9
echo running >"$d/$run_id.state"
# fd 9 is closed for the script, so a daemon it leaves behind can't hold the lock; the lock
# is released when this shell ends.
( set -a; . "$d/$run_id.env"; set +a; exec "$script" 9>&- ) >"$d/$run_id.log" 2>&1
echo $? >"$d/$run_id.exit.tmp"
mv "$d/$run_id.exit.tmp" "$d/$run_id.exit"
