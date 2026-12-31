"""Choose the open PRs that are due for a resolve run: those that conflict with master, and clean
ones that would leave master with a second migration head.

Lists the open PRs to the base branch with `gh pr list` and prints the numbers of the due PRs, as a
JSON array on stdout (oldest number first). Everything else goes to stderr. A PR is due when its
mergeability is CONFLICTING, or when it is MERGEABLE and adds Alembic migrations that, merged with
the base branch's, make more heads than the base has and more than one. That is read through the API
only (the PR's added files and the files' text, parsed, never run); a PR's code is never checked out.
Skipped: PRs from forks (their code is untrusted and the bot can't push there) and PRs
carrying the skip label (`ready-for-human`: a run already failed to resolve them; removing the
label allows another try). Drafts and PRs of any author or branch name count.

GitHub computes mergeability in the background, so a PR is UNKNOWN right after a merge. The script
asks again, up to --attempts times, --interval seconds apart. A PR still UNKNOWN at the end is left
out, neither clean nor conflicting: a later check asks again.

The workflow: .github/workflows/resolve-conflicts.yml; how it works: docs/agents/resolve-conflicts.md.

Usage: pick_conflicting_prs.py --heads-in <versions dir>   (the resolve job: heads of a local checkout)
       pick_conflicting_prs.py [--base master] [--skip-label ready-for-human] [--attempts 12] [--interval 10]
Env: GH_TOKEN, GH_REPO (the repository `gh` works on)
"""

import argparse
import ast
import json
import subprocess
import sys
import time
from pathlib import Path

CONFLICTING = "CONFLICTING"
UNKNOWN = "UNKNOWN"
MERGEABLE = "MERGEABLE"
PR_LIMIT = 500
VERSIONS_DIR = "cockpit-api/alembic/versions/"
RAW = "Accept: application/vnd.github.raw"


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def list_prs(base: str) -> list[dict[str, object]]:
    prs = json.loads(
        gh("pr", "list", "--state", "open", "--base", base, "--limit", str(PR_LIMIT), "--json", "number,mergeable,isCrossRepository,labels")
    )
    if len(prs) >= PR_LIMIT:
        raise RuntimeError(f"{PR_LIMIT} PRs listed, so some may be missing; raise the limit.")
    return prs


def read_file(path: str, ref: str) -> str:
    return gh("api", "-H", RAW, f"repos/{{owner}}/{{repo}}/contents/{path}?ref={ref}")


def parse_revision(source: str) -> tuple[str, tuple[str, ...]] | None:
    """The (revision, down_revisions) an Alembic file declares, read from its syntax tree; None when it declares none."""
    values: dict[str, object] = {}
    for node in ast.parse(source).body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            name, value = node.target.id, node.value
        elif isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name, value = node.targets[0].id, node.value
        else:
            continue
        if name in ("revision", "down_revision"):
            values[name] = ast.literal_eval(value)
    revision, down = values.get("revision"), values.get("down_revision")
    if not isinstance(revision, str):
        return None
    parents = (down,) if isinstance(down, str) else tuple(down) if isinstance(down, (tuple, list)) else ()
    return revision, tuple(parents)


def count_heads(graph: dict[str, tuple[str, ...]]) -> int:
    return len(set(graph) - {parent for parents in graph.values() for parent in parents})


class MigrationHeads:
    """Heads of the base branch's migrations, and what a PR's added migrations do to them."""

    def __init__(self, base: str) -> None:
        self.base = base
        self._graph: dict[str, tuple[str, ...]] | None = None

    def base_graph(self) -> dict[str, tuple[str, ...]]:
        if self._graph is None:
            listing = json.loads(gh("api", f"repos/{{owner}}/{{repo}}/contents/{VERSIONS_DIR.rstrip('/')}?ref={self.base}"))
            self._graph = {}
            for entry in listing:
                if entry["name"].endswith(".py"):
                    parsed = parse_revision(read_file(entry["path"], self.base))
                    if parsed:
                        self._graph[parsed[0]] = parsed[1]
        return self._graph

    def added_by(self, number: int) -> dict[str, tuple[str, ...]]:
        files = json.loads(gh("api", "--paginate", "--slurp", f"repos/{{owner}}/{{repo}}/pulls/{number}/files?per_page=100"))
        paths = [
            f["filename"]
            for page in files
            for f in page
            if f["status"] == "added" and f["filename"].startswith(VERSIONS_DIR) and f["filename"].endswith(".py")
        ]
        if not paths:
            return {}
        sha = json.loads(gh("pr", "view", str(number), "--json", "headRefOid"))["headRefOid"]
        added: dict[str, tuple[str, ...]] = {}
        for path in paths:
            parsed = parse_revision(read_file(path, sha))
            if parsed:
                added[parsed[0]] = parsed[1]
        return added

    def second_head(self, number: int) -> bool:
        """The PR, merged into the base, leaves more heads than the base has and more than one."""
        added = self.added_by(number)
        if not added:
            return False
        base = self.base_graph()
        merged = count_heads({**base, **added})
        return merged > 1 and merged > count_heads(base)


def second_head_or_none(heads: "MigrationHeads", number: int) -> bool:
    """MigrationHeads.second_head, but a PR whose migrations can't be read is logged and not due.

    A PR's files are its author's input: one that doesn't parse must not stop the other PRs from being picked.
    """
    try:
        return heads.second_head(number)
    except (subprocess.CalledProcessError, SyntaxError, ValueError, KeyError) as error:
        print(f"#{number}: its migrations could not be read ({type(error).__name__}), not checked for a second head.", file=sys.stderr)
        return False


def heads_in(directory: Path) -> int:
    """The number of heads of the migrations in a local directory."""
    graph: dict[str, tuple[str, ...]] = {}
    for path in sorted(directory.glob("*.py")):
        parsed = parse_revision(path.read_text())
        if parsed:
            graph[parsed[0]] = parsed[1]
    return count_heads(graph)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="master")
    parser.add_argument("--skip-label", default="ready-for-human")
    parser.add_argument("--attempts", type=int, default=12)
    parser.add_argument("--interval", type=float, default=10)
    parser.add_argument("--heads-in", type=Path, help="print the number of migration heads in this directory and stop")
    args = parser.parse_args(argv[1:])
    if args.heads_in:
        print(heads_in(args.heads_in))
        return 0

    conflicting: set[int] = set()
    heads = MigrationHeads(args.base)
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
            elif pr["mergeable"] == MERGEABLE and second_head_or_none(heads, number):
                print(f"#{number}: merges cleanly but would leave {args.base} with a second migration head.", file=sys.stderr)
                conflicting.add(number)
            # Otherwise clean with one head: nothing to do.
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
