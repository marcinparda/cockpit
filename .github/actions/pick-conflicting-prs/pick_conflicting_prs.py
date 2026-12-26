"""Choose the open PRs that conflict with master and are due for a resolve run.

Lists the open PRs to the base branch with `gh pr list` and prints the numbers of the PRs whose
mergeability is CONFLICTING, as a JSON array on stdout (oldest number first). Everything else goes
to stderr. Skipped: PRs from forks (their code is untrusted and the bot can't push there) and PRs
carrying the skip label (`ready-for-human`: a run already failed to resolve them; removing the
label allows another try). Drafts and PRs of any author or branch name count.

GitHub computes mergeability in the background, so a PR is UNKNOWN right after a merge. The script
asks again, up to --attempts times, --interval seconds apart. A PR still UNKNOWN at the end is left
out, neither clean nor conflicting: a later check asks again.

The workflow: .github/workflows/resolve-conflicts.yml; how it works: docs/agents/resolve-conflicts.md.

Usage: pick_conflicting_prs.py [--base master] [--skip-label ready-for-human] [--attempts 12] [--interval 10]
Env: GH_TOKEN, GH_REPO (the repository `gh` works on)
"""

import argparse
import json
import subprocess
import sys
import time

CONFLICTING = "CONFLICTING"
UNKNOWN = "UNKNOWN"
PR_LIMIT = 500


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def list_prs(base: str) -> list[dict[str, object]]:
    prs = json.loads(
        gh("pr", "list", "--state", "open", "--base", base, "--limit", str(PR_LIMIT), "--json", "number,mergeable,isCrossRepository,labels")
    )
    if len(prs) >= PR_LIMIT:
        raise RuntimeError(f"{PR_LIMIT} PRs listed, so some may be missing; raise the limit.")
    return prs


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="master")
    parser.add_argument("--skip-label", default="ready-for-human")
    parser.add_argument("--attempts", type=int, default=12)
    parser.add_argument("--interval", type=float, default=10)
    args = parser.parse_args(argv[1:])

    conflicting: set[int] = set()
    undecided: set[int] | None = None
    for attempt in range(1, args.attempts + 1):
        undecided_now: set[int] = set()
        for pr in list_prs(args.base):
            number = int(pr["number"])  # type: ignore[arg-type]
            if undecided is not None and number not in undecided:
                continue  # settled on an earlier attempt
            labels = {label["name"] for label in pr["labels"]}  # type: ignore[attr-defined]
            if pr["isCrossRepository"]:
                print(f"#{number}: from a fork, skipped.", file=sys.stderr)
            elif args.skip_label in labels:
                print(f"#{number}: has {args.skip_label}, skipped.", file=sys.stderr)
            elif pr["mergeable"] == CONFLICTING:
                print(f"#{number}: conflicts with {args.base}.", file=sys.stderr)
                conflicting.add(number)
            elif pr["mergeable"] == UNKNOWN:
                undecided_now.add(number)
            # MERGEABLE: clean, nothing to do.
        undecided = undecided_now
        if not undecided or attempt == args.attempts:
            break
        print(f"Mergeability still unknown for {sorted(undecided)}; asking again in {args.interval:g}s.", file=sys.stderr)
        time.sleep(args.interval)
    if undecided:
        print(f"Mergeability still unknown for {sorted(undecided)}: left for the next check.", file=sys.stderr)
    print(json.dumps(sorted(conflicting)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
