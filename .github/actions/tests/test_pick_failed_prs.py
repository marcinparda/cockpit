"""Tests for the failed-checks PR picker (.github/actions/pick-failed-prs/pick_failed_prs.py).

Each test runs the script with a fake `gh` first on PATH: `gh pr list` answers with the PRs a test
sets, `gh run list` with the start times of the running pickup runs. No network.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "pick-failed-prs" / "pick_failed_prs.py"

FAKE_GH = """#!/usr/bin/env python3
import os, sys
what = " ".join(sys.argv[1:3])
if what == "pr list":
    print(open(os.environ["FAKE_PRS"]).read())
elif what == "run list":
    print(open(os.environ["FAKE_RUNS"]).read())
else:
    sys.exit(1)
"""

GREEN = [{"__typename": "CheckRun", "status": "COMPLETED", "conclusion": "SUCCESS"}]
RED = [
    {"__typename": "CheckRun", "status": "COMPLETED", "conclusion": "SUCCESS"},
    {"__typename": "CheckRun", "status": "COMPLETED", "conclusion": "FAILURE"},
]
RUNNING = [{"__typename": "CheckRun", "status": "IN_PROGRESS", "conclusion": ""}, *RED]


def pr(
    number: int,
    checks: list[dict[str, object]],
    *labels: str,
    fork: bool = False,
    mergeable: str = "MERGEABLE",
    sha: str = "aaa",
    created: str = "2026-01-01T00:00:00Z",
) -> dict[str, object]:
    return {
        "number": number,
        "mergeable": mergeable,
        "isCrossRepository": fork,
        "labels": [{"name": name} for name in labels],
        "headRefOid": sha,
        "createdAt": created,
        "statusCheckRollup": checks,
    }


class PickFailedPrsTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        fake = self.dir / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)

    def pick(self, prs: list[dict[str, object]], *args: str, pickup_starts: tuple[str, ...] = ()) -> list[int]:
        (self.dir / "prs.json").write_text(json.dumps(prs))
        (self.dir / "runs.json").write_text(json.dumps([{"startedAt": start} for start in pickup_starts]))
        env = {
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "FAKE_PRS": str(self.dir / "prs.json"),
            "FAKE_RUNS": str(self.dir / "runs.json"),
        }
        done = subprocess.run([sys.executable, "-I", str(SCRIPT), *args], env=env, capture_output=True, text=True, check=True)
        return json.loads(done.stdout)

    def test_picks_the_red_pr_and_leaves_green_ones(self) -> None:
        self.assertEqual(self.pick([pr(1, GREEN), pr(2, RED), pr(3, GREEN)]), [2])

    def test_nothing_red(self) -> None:
        self.assertEqual(self.pick([pr(1, GREEN)]), [])

    def test_unfinished_checks_start_no_repair(self) -> None:
        self.assertEqual(self.pick([pr(1, RUNNING)]), [])

    def test_a_pr_without_checks_is_not_picked(self) -> None:
        self.assertEqual(self.pick([pr(1, [])]), [])

    def test_a_failed_commit_status_counts_and_a_pending_one_waits(self) -> None:
        self.assertEqual(self.pick([pr(1, [{"__typename": "StatusContext", "state": "FAILURE"}])]), [1])
        self.assertEqual(self.pick([pr(1, [{"__typename": "StatusContext", "state": "PENDING"}, *RED])]), [])

    def test_cancelled_and_skipped_checks_are_not_failures(self) -> None:
        checks = [
            {"__typename": "CheckRun", "status": "COMPLETED", "conclusion": "CANCELLED"},
            {"__typename": "CheckRun", "status": "COMPLETED", "conclusion": "SKIPPED"},
        ]
        self.assertEqual(self.pick([pr(1, checks)]), [])

    def test_a_check_of_an_older_commit_starts_no_repair(self) -> None:
        prs = [pr(1, RED, sha="new"), pr(2, RED, sha="old")]
        self.assertEqual(self.pick(prs, "--head-sha", "old"), [2])
        self.assertEqual(self.pick(prs, "--head-sha", "stale"), [])

    def test_a_pr_with_a_conflict_is_left_to_the_conflict_workflow(self) -> None:
        self.assertEqual(self.pick([pr(1, RED, mergeable="CONFLICTING"), pr(2, RED, mergeable="UNKNOWN")]), [2])

    def test_a_pr_a_running_pickup_run_opened_is_skipped(self) -> None:
        prs = [pr(1, RED, created="2026-01-01T10:30:00Z"), pr(2, RED, created="2026-01-01T09:00:00Z")]
        self.assertEqual(self.pick(prs, pickup_starts=("2026-01-01T10:00:00Z",)), [2])

    def test_ready_for_human_is_skipped(self) -> None:
        self.assertEqual(self.pick([pr(1, RED, "ready-for-human"), pr(2, RED, "enhancement")]), [2])

    def test_the_maintainers_pr_and_a_draft_count(self) -> None:
        draft = pr(1, RED) | {"isDraft": True, "author": {"login": "marcinparda"}}
        self.assertEqual(self.pick([draft]), [1])

    def test_a_fork_is_skipped(self) -> None:
        self.assertEqual(self.pick([pr(1, RED, fork=True), pr(2, RED)]), [2])

    def test_only_narrows_to_one_pr(self) -> None:
        self.assertEqual(self.pick([pr(1, RED), pr(2, RED)], "--only", "2"), [2])


if __name__ == "__main__":
    unittest.main()
