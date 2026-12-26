"""Tests for the close-finished-spec script (.github/actions/close-finished-spec/close_finished_spec.py).

Each test runs the script with a fake `gh` first on PATH. The fake answers `gh issue view` and
`gh issue list` from the issues a test sets and logs every write, so the tests read back what the
script asked GitHub to do. No network.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "close-finished-spec" / "close_finished_spec.py"

FAKE_GH = """#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
issues = json.load(open(os.environ["FAKE_ISSUES"]))
if args[:2] == ["issue", "view"]:
    issue = next(i for i in issues if str(i["number"]) == args[2])
    print(json.dumps(issue))
elif args[:2] == ["issue", "list"]:
    print(json.dumps(issues))
else:
    with open(os.environ["FAKE_GH_LOG"], "a") as log:
        log.write(json.dumps(args) + "\\n")
"""


def issue(number: int, **overrides: object) -> dict[str, object]:
    data: dict[str, object] = {
        "number": number,
        "title": f"Issue {number}",
        "body": "",
        "state": "CLOSED",
        "stateReason": "COMPLETED",
        "labels": [],
    }
    data.update(overrides)
    return data


def ticket(number: int, parent: int = 1, **overrides: object) -> dict[str, object]:
    return issue(number, body=f"## Parent\n\n#{parent}\n\n## What to build\n\nX.\n", **overrides)


def spec(*labels: str, state: str = "OPEN") -> dict[str, object]:
    return issue(1, state=state, stateReason=None, labels=[{"name": name} for name in ("spec", *labels)])


class CloseFinishedSpecTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        fake = self.dir / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)
        self.log = self.dir / "gh.log"

    def closed(self, number: int, *issues: dict[str, object]) -> subprocess.CompletedProcess[str]:
        listing = self.dir / "issues.json"
        listing.write_text(json.dumps(list(issues)))
        env = {
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "FAKE_ISSUES": str(listing),
            "FAKE_GH_LOG": str(self.log),
        }
        return subprocess.run(
            [sys.executable, str(SCRIPT), str(number)], env=env, capture_output=True, text=True, check=False
        )

    def calls(self) -> list[list[str]]:
        return [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def test_closes_the_spec_when_its_last_ticket_closes_and_lists_the_tickets(self) -> None:
        result = self.closed(3, spec(), ticket(3), ticket(2))
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = self.calls()
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][:3], ["issue", "close", "1"])
        self.assertIn("- #2 Issue 2\n- #3 Issue 3", calls[0][4])

    def test_marks_a_spec_with_a_dropped_ticket_needs_triage_and_names_it(self) -> None:
        result = self.closed(3, spec(), ticket(2), ticket(3, stateReason="NOT_PLANNED"))
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = self.calls()
        self.assertEqual(calls[0], ["issue", "edit", "1", "--add-label", "needs-triage"])
        self.assertEqual(calls[1][:3], ["issue", "comment", "1"])
        self.assertIn("- #3 Issue 3", calls[1][4])
        self.assertNotIn("- #2", calls[1][4])
        self.assertEqual(len(calls), 2)

    def test_leaves_a_spec_with_a_triage_label_alone(self) -> None:
        for label in ("needs-triage", "needs-info", "ready-for-agent", "ready-for-human"):
            with self.subTest(label=label):
                result = self.closed(3, spec(label), ticket(3))
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.calls(), [])

    def test_changes_nothing_while_a_sibling_ticket_is_open(self) -> None:
        self.assertEqual(self.closed(3, spec(), ticket(3), ticket(2, state="OPEN", stateReason=None)).returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_changes_nothing_for_an_issue_without_a_parent(self) -> None:
        self.assertEqual(self.closed(3, spec(), issue(3, body="No parent here.")).returncode, 0)
        self.assertEqual(self.calls(), [])

    def test_changes_nothing_when_the_parent_is_not_an_open_spec(self) -> None:
        not_a_spec = issue(1, state="OPEN", stateReason=None, labels=[{"name": "enhancement"}])
        already_closed = spec(state="CLOSED")
        for parent in (not_a_spec, already_closed):
            with self.subTest(parent=parent["labels"]):
                self.assertEqual(self.closed(3, parent, ticket(3)).returncode, 0)
                self.assertEqual(self.calls(), [])

    def test_a_mention_outside_the_parent_section_is_not_a_ticket(self) -> None:
        mention = issue(2, state="OPEN", stateReason=None, body="## Parent\n\n#99\n\n## Notes\n\nSee #1.")
        self.assertEqual(self.closed(3, spec(), ticket(3), mention).returncode, 0)
        self.assertEqual(self.calls()[0][:3], ["issue", "close", "1"])

    def test_fails_without_a_numeric_argument(self) -> None:
        result = self.closed("abc", spec())  # type: ignore[arg-type]
        self.assertEqual(result.returncode, 2)
        self.assertIn("usage", result.stderr)


if __name__ == "__main__":
    unittest.main()
