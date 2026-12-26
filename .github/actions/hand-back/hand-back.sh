#!/usr/bin/env bash
# Hand a pickup-run issue back: comment with the AI disclaimer, the reason and the run link,
# unassign the bot, and swap the pickup label for <label>. Does nothing when the issue no longer
# carries the pickup label, so a second hand-back in the same run is harmless.
#
# --body-file <path> adds the handoff Claude wrote (what was tried, where the run stopped, how to
# continue) under a "## Handoff" heading below the reason. A missing or blank file does not fail
# the hand-back: the comment says no handoff was written instead.
#
# `release` in place of a label releases the issue instead, for a run that failed for a reason
# outside the issue (usage limit, setup): the bot is unassigned, the pickup label stays so a later
# run retries it, no comment is posted, and the reason goes to the job summary. Does nothing when
# the bot is no longer assigned, so repeated releases never touch the issue again.
#
# `blocked` sets the issue aside because other open work changes the same code: it records the
# blocker, keeps the pickup label, unassigns the bot and comments with the blocker, the reason and
# the handoff, so the issue is picked again once the blocker closes. The blocker is given with
# `--blocker <issue>` (the issue the overlapping PR closes, or the in-progress issue itself),
# recorded as a native `blocked_by` dependency, or with `--blocker-pr <pr>` (a PR that closes no
# issue), recorded as a `Blocked by` line at the end of the issue's body. When the blocker can't be
# recorded, the issue is handed back as needs-triage instead, with that failure added to the
# reason, so it never stays pickable without a blocker. Does nothing when the bot is no longer
# assigned, like release.
# The pickup run: docs/agents/pickup-run.md
#
# Usage: hand-back.sh <issue> <needs-triage|needs-info|release|blocked> <reason>
#          [--blocker <issue> | --blocker-pr <pr>] [--body-file <path>]
# Env: GH_TOKEN, BOT_LOGIN, PICKUP_LABEL, RUN_URL; GITHUB_STEP_SUMMARY when set
set -euo pipefail

usage="usage: hand-back.sh <issue> <needs-triage|needs-info|release|blocked> <reason> [--blocker <issue> | --blocker-pr <pr>] [--body-file <path>]"
issue=${1:-}
label=${2:-}
reason=${3:-}
# A reason of `--body-file` means the reason itself was left out.
if [ -z "$issue" ] || [ -z "$label" ] || [ -z "$reason" ] || [ "$reason" = --body-file ]; then
  echo "$usage" >&2
  exit 2
fi
# Other trailing arguments are ignored, as they always were.
with_handoff=false
body_file=""
blocker=""
blocker_pr=""
shift 3
while [ $# -gt 0 ]; do
  case $1 in
    --body-file)
      with_handoff=true
      body_file=${2:-}
      shift 2 || shift
      ;;
    --blocker)
      blocker=${2:-}
      shift 2 || shift
      ;;
    --blocker-pr)
      blocker_pr=${2:-}
      shift 2 || shift
      ;;
    *) shift ;;
  esac
done
case $label in
  needs-triage | needs-info | release) ;;
  blocked)
    blocker=${blocker#\#}
    blocker_pr=${blocker_pr#\#}
    if { [ -z "$blocker" ] && [ -z "$blocker_pr" ]; } || { [ -n "$blocker" ] && [ -n "$blocker_pr" ]; } \
      || ! [[ ${blocker:-$blocker_pr} =~ ^[0-9]+$ ]] || [ "${blocker:-$blocker_pr}" = "$issue" ]; then
      echo "hand-back: blocked needs exactly one of --blocker <issue> or --blocker-pr <pr>, a number other than the issue itself. $usage" >&2
      exit 2
    fi
    ;;
  *)
    echo "hand-back: label must be needs-triage, needs-info, release or blocked, not '$label'. $usage" >&2
    exit 2
    ;;
esac

# Read into a variable first: a pipe into `grep -q` can close early and fail gh under pipefail, and
# a failed read must stop the script, never pass as "already handed back".
labels=$(gh issue view "$issue" --json labels --jq '.labels[].name')
if ! grep -qx "$PICKUP_LABEL" <<< "$labels"; then
  echo "Issue #$issue no longer has $PICKUP_LABEL: already handed back."
  exit 0
fi

if [ "$label" = release ]; then
  assignees=$(gh issue view "$issue" --json assignees --jq '.assignees[].login')
  if ! grep -qx "$BOT_LOGIN" <<< "$assignees"; then
    echo "$BOT_LOGIN is no longer assigned to #$issue: already released."
    exit 0
  fi
  gh issue edit "$issue" --remove-assignee "$BOT_LOGIN"
  message="Released #$issue: $BOT_LOGIN unassigned, $PICKUP_LABEL kept, so a later run retries it. $reason"
  echo "$message"
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    printf '%s\n' "$message" >> "$GITHUB_STEP_SUMMARY"
  fi
  exit 0
fi

if [ "$label" = blocked ]; then
  assignees=$(gh issue view "$issue" --json assignees --jq '.assignees[].login')
  if ! grep -qx "$BOT_LOGIN" <<< "$assignees"; then
    echo "$BOT_LOGIN is no longer assigned to #$issue: already set aside."
    exit 0
  fi
  # Record the blocker first; every failure here falls back to a hand-back as needs-triage.
  if [ -n "$blocker" ]; then
    reference="#$blocker"
    blocker_id=$(gh api "repos/{owner}/{repo}/issues/$blocker" --jq .id) \
      && gh api --method POST "repos/{owner}/{repo}/issues/$issue/dependencies/blocked_by" -F "issue_id=$blocker_id" > /dev/null \
      && recorded=true || recorded=false
  else
    reference="PR #$blocker_pr"
    current=$(gh issue view "$issue" --json body --jq .body) \
      && { grep -qxF "Blocked by: #$blocker_pr" <<< "$current" \
        || { printf '%s\n\nBlocked by: #%s\n' "$current" "$blocker_pr" > "${RUNNER_TEMP:-/tmp}/blocked-body.md" \
          && gh issue edit "$issue" --body-file "${RUNNER_TEMP:-/tmp}/blocked-body.md"; }; } \
      && recorded=true || recorded=false
  fi
  if [ "$recorded" != true ]; then
    reason="$reason (The run could not record $reference as the blocker, so the issue is handed back instead of left pickable.)"
    label=needs-triage
    blocker=""
    blocker_pr=""
  fi
fi

body="${RUNNER_TEMP:-/tmp}/hand-back.md"
{
  if [ "$label" = blocked ]; then
    printf '%s\n\n%s\n\n' \
      '> *This was generated by AI during a pickup run.*' \
      "The pickup run set this issue aside: it waits for $reference, which changes the same code. $reason"
  else
    printf '%s\n\n%s\n\n' \
      '> *This was generated by AI during a pickup run.*' \
      "The pickup run handed this issue back. $reason"
  fi
  if [ "$with_handoff" = true ]; then
    handoff=""
    if [ -n "$body_file" ] && [ -f "$body_file" ]; then
      handoff=$(cat "$body_file")
    fi
    if [ -n "${handoff//[[:space:]]/}" ]; then
      printf '## Handoff\n\n%s\n\n' "$handoff"
    else
      printf '_No handoff was written._\n\n'
    fi
  fi
  if [ "$label" = blocked ]; then
    printf '%s\n\nRun: %s\n' "It keeps $PICKUP_LABEL and is picked again once $reference closes." "$RUN_URL"
  else
    printf '%s\n\nRun: %s\n' "Any draft PR it opened stays open." "$RUN_URL"
  fi
} > "$body"
gh issue comment "$issue" --body-file "$body"
if [ "$label" = blocked ]; then
  gh issue edit "$issue" --remove-assignee "$BOT_LOGIN"
  exit 0
fi
gh issue edit "$issue" --remove-assignee "$BOT_LOGIN" --remove-label "$PICKUP_LABEL" --add-label "$label"
