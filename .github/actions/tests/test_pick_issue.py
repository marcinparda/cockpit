"""Tests for the pick-issue local action's script (.github/actions/pick-issue/pick_issue.py).

Each test feeds the script fixture issue data shaped like `gh api --paginate --slurp
repos/<repo>/issues?state=open` (a list of pages, each a list of issues and pull requests) and
reads back what it prints and its exit code. No network.

Run: make actions-test
"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "pick-issue" / "pick_issue.py"
LABEL = "ready-for-agent"
BOT = "WalleMP"


def issue(number: int, created: str, **overrides: object) -> dict[str, object]:
    """An open issue the way the REST API lists it, pickable unless overridden."""
    data: dict[str, object] = {
        "number": number,
        "created_at": created,
        "user": {"login": "marcinparda"},
        "labels": [{"name": LABEL}],
        "assignees": [],
        "body": "",
        "issue_dependencies_summary": {"blocked_by": 0, "total_blocked_by": 0},
    }
    data.update(overrides)
    return data


def pull_request(number: int, created: str) -> dict[str, object]:
    """An open pull request: the issues endpoint lists these too."""
    return issue(number, created, pull_request={"url": f"https://api.github.com/pulls/{number}"})


class PickIssueTest(unittest.TestCase):
    def pick(self, *pages: list[dict[str, object]]) -> subprocess.CompletedProcess[str]:
        return self.pick_raw(json.dumps(list(pages)))

    def pick_raw(self, stdin: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--label", LABEL],
            check=False,
            input=stdin,
            capture_output=True,
            text=True,
        )

    def assertPicks(self, result: subprocess.CompletedProcess[str], number: int | None) -> None:
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "" if number is None else f"{number}\n")

    def test_picks_the_oldest_pickable_issue(self) -> None:
        result = self.pick(
            [
                issue(30, "2026-11-03T00:00:00Z"),
                issue(12, "2026-11-01T00:00:00Z"),
                issue(20, "2026-11-02T00:00:00Z"),
            ]
        )
        self.assertPicks(result, 12)

    def test_looks_across_every_page(self) -> None:
        result = self.pick([issue(30, "2026-11-03T00:00:00Z")], [issue(5, "2026-10-01T00:00:00Z")])
        self.assertPicks(result, 5)

    def test_picks_nothing_when_no_issue_is_open(self) -> None:
        self.assertPicks(self.pick([]), None)

    def test_skips_an_issue_without_the_label(self) -> None:
        result = self.pick(
            [
                issue(1, "2026-11-01T00:00:00Z", labels=[{"name": "needs-triage"}]),
                issue(2, "2026-11-02T00:00:00Z"),
            ]
        )
        self.assertPicks(result, 2)

    def test_skips_an_assigned_issue(self) -> None:
        result = self.pick(
            [
                issue(1, "2026-11-01T00:00:00Z", assignees=[{"login": BOT}]),
                issue(2, "2026-11-02T00:00:00Z"),
            ]
        )
        self.assertPicks(result, 2)

    def test_skips_an_issue_with_an_open_native_blocker(self) -> None:
        blocked = issue(1, "2026-11-01T00:00:00Z", issue_dependencies_summary={"blocked_by": 1, "total_blocked_by": 1})
        self.assertPicks(self.pick([blocked, issue(2, "2026-11-02T00:00:00Z")]), 2)

    def test_picks_an_issue_whose_native_blockers_are_all_closed(self) -> None:
        unblocked = issue(
            1, "2026-11-01T00:00:00Z", issue_dependencies_summary={"blocked_by": 0, "total_blocked_by": 2}
        )
        self.assertPicks(self.pick([unblocked, issue(2, "2026-11-02T00:00:00Z")]), 1)

    def test_skips_an_issue_blocked_by_an_open_issue_on_an_inline_line(self) -> None:
        blocked = issue(1, "2026-11-01T00:00:00Z", body="Blocked by: #40, #41\n\nDo the thing.")
        open_blocker = issue(41, "2026-12-01T00:00:00Z", labels=[])
        self.assertPicks(self.pick([blocked, issue(2, "2026-11-02T00:00:00Z"), open_blocker]), 2)

    def test_skips_an_issue_blocked_by_an_open_issue_in_a_blocked_by_section(self) -> None:
        bodies = {
            "heading": "## What to build\n\nX.\n\n## Blocked by\n\n- #40\n",
            "bold": "**Blocked by:**\n- #40 the schema change\n",
            "url": "Blocked by: https://github.com/marcinparda/cockpit/issues/40\n",
        }
        open_blocker = issue(40, "2026-12-01T00:00:00Z", labels=[])
        for form, body in bodies.items():
            with self.subTest(form=form):
                blocked = issue(1, "2026-11-01T00:00:00Z", body=body)
                self.assertPicks(self.pick([blocked, issue(2, "2026-11-02T00:00:00Z"), open_blocker]), 2)

    def test_counts_an_open_pull_request_on_the_blocked_by_line_as_a_blocker(self) -> None:
        blocked = issue(1, "2026-11-01T00:00:00Z", body="Blocked by: #40")
        self.assertPicks(
            self.pick([blocked, issue(2, "2026-11-02T00:00:00Z"), pull_request(40, "2026-12-01T00:00:00Z")]), 2
        )

    def test_picks_an_issue_whose_blocked_by_line_names_only_closed_issues(self) -> None:
        # Closed issues are not in the open listing, so #40 and #41 read as closed.
        body = "## Blocked by\n\n- #40\n- #41\n\n## Notes\n\nSee #2 for context."
        self.assertPicks(self.pick([issue(1, "2026-11-01T00:00:00Z", body=body), issue(2, "2026-11-02T00:00:00Z")]), 1)

    def test_ignores_issue_references_outside_the_blocked_by_lines(self) -> None:
        body = "## Blocked by\n\n- None (can start immediately)\n\n## Notes\n\nFollows up #2."
        self.assertPicks(self.pick([issue(1, "2026-11-01T00:00:00Z", body=body), issue(2, "2026-11-02T00:00:00Z")]), 1)

    def test_handles_an_issue_without_a_dependency_summary(self) -> None:
        self.assertPicks(self.pick([issue(1, "2026-11-01T00:00:00Z", issue_dependencies_summary=None)]), 1)

    def test_handles_an_issue_with_no_body(self) -> None:
        self.assertPicks(self.pick([issue(1, "2026-11-01T00:00:00Z", body=None)]), 1)

    def test_picks_an_issue_whatever_its_author(self) -> None:
        # The ready-for-agent label is the approval; who opened the issue doesn't matter.
        by_someone_else = issue(1, "2026-11-01T00:00:00Z", user={"login": "someone-else"})
        self.assertPicks(self.pick([by_someone_else, issue(2, "2026-11-02T00:00:00Z")]), 1)

    def test_never_picks_a_pull_request(self) -> None:
        self.assertPicks(self.pick([pull_request(1, "2026-11-01T00:00:00Z"), issue(2, "2026-11-02T00:00:00Z")]), 2)

    def test_fails_on_input_that_is_not_the_paginated_listing(self) -> None:
        malformed = {
            "not json": "nope",
            "not a list of pages": json.dumps({"number": 1}),
            "an item without its fields": json.dumps([[{"number": 1}]]),
            "an item that is not an object": json.dumps([[1]]),
            "a body that is not text": json.dumps([[issue(1, "2026-11-01T00:00:00Z", body=5)]]),
            "labels that are not a list": json.dumps([[issue(1, "2026-11-01T00:00:00Z", labels="ready-for-agent")]]),
            "a dependency summary without its count": json.dumps(
                [[issue(1, "2026-11-01T00:00:00Z", issue_dependencies_summary={"total_blocked_by": 1})]]
            ),
        }
        for name, stdin in malformed.items():
            with self.subTest(input=name):
                result = self.pick_raw(stdin)
                self.assertEqual(result.returncode, 2)
                self.assertEqual(result.stdout, "")
                self.assertIn("pick_issue", result.stderr)


if __name__ == "__main__":
    unittest.main()
