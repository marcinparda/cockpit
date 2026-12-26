"""Decide what a closed issue means for its parent spec, and do it.

Run when an issue closes. The parent is the issue its `## Parent` section links. The script acts
only when the parent is open, carries the `spec` label and every ticket of it is closed (tickets:
the issues whose `## Parent` section links the spec). Then:

- The parent carries no triage label and every ticket was completed: close the spec with a comment
  listing the tickets.
- The parent carries no triage label and a ticket was closed as not planned: leave the spec open,
  add `needs-triage` and comment which tickets were dropped.
- The parent carries a triage label: leave it alone; `/triage` lists it for the maintainer.

An issue without a parent, or with sibling tickets still open, changes nothing. The workflow:
.github/workflows/close-finished-spec.yml; the rules: docs/agents/issue-tracker.md.

Usage: close_finished_spec.py <closed issue number>
Env: GH_TOKEN, GH_REPO (the repository `gh` works on)
"""

import json
import re
import subprocess
import sys

SPEC_LABEL = "spec"
TRIAGE_LABELS = {"needs-triage", "needs-info", "ready-for-agent", "ready-for-human"}
NOT_PLANNED = "NOT_PLANNED"
ISSUE_LIMIT = 1000
DISCLAIMER = "> *This was posted by the close-finished-spec workflow.*"

PARENT_HEADING = re.compile(r"^#{1,6}\s*parent\b", re.IGNORECASE)
HEADING = re.compile(r"^#{1,6}\s")
REFERENCE = re.compile(r"(?:#|/issues/)(\d+)\b")


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def parent_of(body: str | None) -> int | None:
    """The first issue number in the `## Parent` section of a ticket body."""
    in_section = False
    for line in (body or "").splitlines():
        if PARENT_HEADING.match(line):
            in_section = True
        elif HEADING.match(line):
            in_section = False
        elif in_section:
            found = REFERENCE.search(line)
            if found:
                return int(found.group(1))
    return None


def ticket_line(ticket: dict[str, object]) -> str:
    return f"- #{ticket['number']} {ticket['title']}"


def main(argv: list[str]) -> int:
    if len(argv) != 2 or not argv[1].isdigit():
        print("usage: close_finished_spec.py <closed issue number>", file=sys.stderr)
        return 2
    closed = json.loads(gh("issue", "view", argv[1], "--json", "number,body"))
    parent = parent_of(closed["body"])
    if parent is None or parent == closed["number"]:
        print(f"#{argv[1]} has no parent: nothing to do.")
        return 0

    spec = json.loads(gh("issue", "view", str(parent), "--json", "state,labels"))
    labels = {label["name"] for label in spec["labels"]}
    if spec["state"] != "OPEN" or SPEC_LABEL not in labels:
        print(f"#{parent} is not an open spec: nothing to do.")
        return 0

    issues = json.loads(
        gh("issue", "list", "--state", "all", "--limit", str(ISSUE_LIMIT), "--json", "number,title,body,state,stateReason")
    )
    if len(issues) >= ISSUE_LIMIT:
        print(f"close_finished_spec: {ISSUE_LIMIT} issues listed, so tickets may be missing; raise the limit.", file=sys.stderr)
        return 1
    tickets = [issue for issue in issues if issue["number"] != parent and parent_of(issue["body"]) == parent]
    if any(ticket["state"] != "CLOSED" for ticket in tickets):
        print(f"#{parent} still has open tickets: nothing to do.")
        return 0
    if labels & TRIAGE_LABELS:
        print(f"#{parent} carries a triage label: left for /triage.")
        return 0

    dropped = [ticket for ticket in tickets if ticket["stateReason"] == NOT_PLANNED]
    if dropped:
        comment = (
            f"{DISCLAIMER}\n\nEvery ticket of this spec is closed, but some were closed as not planned, "
            "so the spec is left open for the maintainer to decide.\n\nDropped:\n\n"
            + "\n".join(ticket_line(ticket) for ticket in dropped)
        )
        gh("issue", "edit", str(parent), "--add-label", "needs-triage")
        gh("issue", "comment", str(parent), "--body", comment)
        print(f"#{parent} marked needs-triage: {len(dropped)} ticket(s) dropped.")
        return 0

    comment = f"{DISCLAIMER}\n\nEvery ticket of this spec is done:\n\n" + "\n".join(
        ticket_line(ticket) for ticket in sorted(tickets, key=lambda ticket: ticket["number"])
    )
    gh("issue", "close", str(parent), "--comment", comment)
    print(f"#{parent} closed: all {len(tickets)} ticket(s) completed.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
