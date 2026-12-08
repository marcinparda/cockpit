"""Print the number of the oldest pickable issue, or nothing when none is pickable.

A pickable issue is open, carries the pickup label, has no assignee, has no open native
`blocked_by` dependency, and names no open issue or pull request on a `Blocked by` line of its
body. The pickup run: docs/agents/pickup-run.md.

Reads stdin: the output of `gh api --paginate --slurp "repos/<repo>/issues?state=open"`, a list
of pages, each a list of open issues and pull requests. Closed issues are not in that listing,
so a `Blocked by` reference missing from it counts as closed.

Exit 0 whether or not an issue was picked; exit 2 when stdin is not that listing.
"""

import argparse
import json
import re
import sys
from typing import NotRequired, TypedDict


class ListingError(ValueError):
    """Stdin is not the open-issue listing this script expects."""


class Label(TypedDict):
    name: str


class DependencySummary(TypedDict):
    blocked_by: int


class Issue(TypedDict):
    """The fields this script reads from one item of the REST open-issue listing."""

    number: int
    created_at: str
    labels: list[Label]
    assignees: list[object]
    body: str | None
    issue_dependencies_summary: NotRequired[DependencySummary | None]
    pull_request: NotRequired[object]


BLOCKED_BY = re.compile(r"^[\s>#*_-]*blocked by\b[*_:\s]*(?P<rest>.*)$", re.IGNORECASE)
BULLET = re.compile(r"^\s*[-*+]\s")
REFERENCE = re.compile(r"(?:#|/issues/|/pull/)(\d+)\b")


def blocked_by_references(body: str | None) -> set[int]:
    """Issue numbers named on a `Blocked by` line, or in the bullet list right under it."""
    references: set[int] = set()
    in_section = False
    for line in (body or "").splitlines():
        marker = BLOCKED_BY.match(line)
        if marker:
            in_section = True
            references.update(int(n) for n in REFERENCE.findall(marker.group("rest")))
        elif in_section and BULLET.match(line):
            references.update(int(n) for n in REFERENCE.findall(line))
        elif line.strip():
            in_section = False
    return references


def is_pickable(item: Issue, label: str, open_numbers: set[int]) -> bool:
    if "pull_request" in item:
        return False
    if label not in {lbl["name"] for lbl in item["labels"]}:
        return False
    if item["assignees"]:
        return False
    dependencies = item.get("issue_dependencies_summary")
    if dependencies and dependencies["blocked_by"] > 0:
        return False
    return not blocked_by_references(item["body"]) & open_numbers


def pick(open_items: list[Issue], label: str) -> int | None:
    """The oldest pickable issue's number among everything open, or None."""
    open_numbers = {item["number"] for item in open_items}
    pickable = [item for item in open_items if is_pickable(item, label, open_numbers)]
    if not pickable:
        return None
    return min(pickable, key=lambda item: (item["created_at"], item["number"]))["number"]


def check_item(item: object) -> Issue:
    """The listing item as an Issue; ListingError when a field this script reads is wrong."""
    if not isinstance(item, dict):
        raise ListingError(f"an item is not an object: {item!r}")
    number, created_at = item.get("number"), item.get("created_at")
    labels, assignees, body = item.get("labels"), item.get("assignees"), item.get("body")
    dependencies = item.get("issue_dependencies_summary")
    if not isinstance(number, int) or not isinstance(created_at, str):
        raise ListingError(f"an item has no number or created_at: {item!r}")
    if not isinstance(labels, list) or not all(
        isinstance(lbl, dict) and isinstance(lbl.get("name"), str) for lbl in labels
    ):
        raise ListingError(f"#{number}: labels is not a list of named labels")
    if not isinstance(assignees, list):
        raise ListingError(f"#{number}: assignees is not a list")
    if body is not None and not isinstance(body, str):
        raise ListingError(f"#{number}: body is not text")
    if dependencies is not None and not (
        isinstance(dependencies, dict) and isinstance(dependencies.get("blocked_by"), int)
    ):
        raise ListingError(f"#{number}: issue_dependencies_summary has no blocked_by count")

    issue: Issue = {
        "number": number,
        "created_at": created_at,
        "labels": [{"name": lbl["name"]} for lbl in labels],
        "assignees": assignees,
        "body": body,
    }
    if dependencies is not None:
        issue["issue_dependencies_summary"] = {"blocked_by": dependencies["blocked_by"]}
    if "pull_request" in item:
        issue["pull_request"] = item["pull_request"]
    return issue


def read_listing(raw: str) -> list[Issue]:
    """Flatten the slurped pages into checked Issues; ValueError when the listing has the wrong shape."""
    pages = json.loads(raw)
    if not isinstance(pages, list) or not all(isinstance(page, list) for page in pages):
        raise ListingError("expected a list of pages, each a list of issues")
    return [check_item(item) for page in pages for item in page]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--label", required=True, help="label that marks an issue ready for pickup")
    args = parser.parse_args()

    try:
        open_items = read_listing(sys.stdin.read())
    except ValueError as error:
        print(f"pick_issue: stdin is not the open-issue listing: {error}", file=sys.stderr)
        return 2
    number = pick(open_items, args.label)
    if number is not None:
        print(number)
    return 0


if __name__ == "__main__":
    sys.exit(main())
