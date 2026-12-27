"""Choose the open PRs whose checks failed and that are due for a repair run.

Lists the open PRs to the base branch with `gh pr list` and prints the numbers of the due ones as a
JSON array on stdout (oldest number first). Everything else goes to stderr. A PR is due when all of:

- it is from a branch of this repo (a fork's code is untrusted and the bot can't push there),
- it doesn't carry the skip label (`ready-for-human`: repairs failed, or a human is on it; removing
  the label allows another try),
- it doesn't conflict with the base branch (the resolve-conflicts workflow goes first),
- no pickup run that started before the PR was opened is still running (that run is working on it),
- with --head-sha: the PR's latest commit is that commit (a check of an older commit is stale),
- every check of its latest commit has finished (none queued or running),
- at least one of them failed (failure, timed out, startup failure, or a commit status that is
  failure or error). Cancelled and skipped checks are not failures.

Drafts and PRs of any author or branch name count. Checks nothing out and runs nothing of any PR.

The workflow: .github/workflows/repair-checks.yml; how it works: docs/agents/repair-checks.md.

Usage: pick_failed_prs.py [--base master] [--skip-label ready-for-human] [--head-sha SHA] [--only PR]
Env: GH_TOKEN, GH_REPO (the repository `gh` works on)
"""

import argparse
import json
import subprocess
import sys

PR_LIMIT = 500
PICKUP_WORKFLOW = "pickup-run.yml"
RED_CONCLUSIONS = {"FAILURE", "TIMED_OUT", "STARTUP_FAILURE"}
RED_STATES = {"FAILURE", "ERROR"}
UNFINISHED_STATES = {"PENDING", "EXPECTED"}


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def list_prs(base: str) -> list[dict[str, object]]:
    prs = json.loads(
        gh(
            "pr", "list", "--state", "open", "--base", base, "--limit", str(PR_LIMIT), "--json",
            "number,mergeable,isCrossRepository,labels,headRefOid,createdAt,statusCheckRollup",
        )
    )
    if len(prs) >= PR_LIMIT:
        raise RuntimeError(f"{PR_LIMIT} PRs listed, so some may be missing; raise the limit.")
    return prs


def running_pickup_starts() -> list[str]:
    runs = json.loads(gh("run", "list", "--workflow", PICKUP_WORKFLOW, "--status", "in_progress", "--json", "startedAt"))
    return [str(run["startedAt"]) for run in runs]


def checks_state(rollup: list[dict[str, object]]) -> tuple[bool, bool]:
    """Return (finished, red) for the checks of a commit."""
    finished = bool(rollup)
    red = False
    for check in rollup:
        if check.get("__typename") == "StatusContext":
            state = check.get("state")
            if state in UNFINISHED_STATES:
                finished = False
            red = red or state in RED_STATES
        else:
            if check.get("status") != "COMPLETED":
                finished = False
            red = red or check.get("conclusion") in RED_CONCLUSIONS
    return finished, red


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="master")
    parser.add_argument("--skip-label", default="ready-for-human")
    parser.add_argument("--head-sha", default="")
    parser.add_argument("--only", type=int, default=0)
    args = parser.parse_args(argv[1:])

    pickup_starts = running_pickup_starts()
    due: list[int] = []
    for pr in list_prs(args.base):
        number = int(pr["number"])  # type: ignore[arg-type]
        if args.only and number != args.only:
            continue
        labels = {label["name"] for label in pr["labels"]}  # type: ignore[attr-defined]
        finished, red = checks_state(pr["statusCheckRollup"])  # type: ignore[arg-type]
        if pr["isCrossRepository"]:
            print(f"#{number}: from a fork, skipped.", file=sys.stderr)
        elif args.skip_label in labels:
            print(f"#{number}: has {args.skip_label}, skipped.", file=sys.stderr)
        elif pr["mergeable"] == "CONFLICTING":
            print(f"#{number}: conflicts with {args.base}, left to the resolve-conflicts workflow.", file=sys.stderr)
        elif any(start <= str(pr["createdAt"]) for start in pickup_starts):
            print(f"#{number}: a pickup run that started before it was opened is still running, skipped.", file=sys.stderr)
        elif args.head_sha and pr["headRefOid"] != args.head_sha:
            print(f"#{number}: the checks belong to an older commit, skipped.", file=sys.stderr)
        elif not finished:
            print(f"#{number}: checks missing or unfinished, skipped.", file=sys.stderr)
        elif red:
            print(f"#{number}: checks failed.", file=sys.stderr)
            due.append(number)
        # All green: nothing to do.
    print(json.dumps(sorted(due)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
