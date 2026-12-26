"""Tests for the conflicting-PR picker (.github/actions/pick-conflicting-prs/pick_conflicting_prs.py).

Each test runs the script with a fake `gh` first on PATH. The fake answers `gh pr list` with the
next listing of a test's sequence (the last one repeats), so a PR can turn from UNKNOWN to
CONFLICTING between two asks. No network, no sleeping.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "pick-conflicting-prs" / "pick_conflicting_prs.py"

FAKE_GH = """#!/usr/bin/env python3
import json, os, sys
listings = json.load(open(os.environ["FAKE_LISTINGS"]))
counter = os.environ["FAKE_COUNTER"]
asked = int(open(counter).read()) if os.path.exists(counter) else 0
open(counter, "w").write(str(asked + 1))
print(json.dumps(listings[min(asked, len(listings) - 1)]))
"""


def pr(number: int, mergeable: str, *labels: str, fork: bool = False) -> dict[str, object]:
    return {
        "number": number,
        "mergeable": mergeable,
        "isCrossRepository": fork,
        "labels": [{"name": name} for name in labels],
    }


class PickConflictingPrsTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        fake = self.dir / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)

    def pick(self, *listings: list[dict[str, object]], attempts: int = 3) -> tuple[list[int], int]:
        (self.dir / "listings.json").write_text(json.dumps(list(listings)))
        env = {
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "FAKE_LISTINGS": str(self.dir / "listings.json"),
            "FAKE_COUNTER": str(self.dir / "counter"),
        }
        done = subprocess.run(
            [sys.executable, "-I", str(SCRIPT), "--attempts", str(attempts), "--interval", "0"],
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        counter = self.dir / "counter"
        return json.loads(done.stdout), int(counter.read_text())

    def test_picks_the_conflicting_pr_and_leaves_clean_ones(self) -> None:
        picked, asked = self.pick([pr(1, "MERGEABLE"), pr(2, "CONFLICTING"), pr(3, "MERGEABLE")])
        self.assertEqual(picked, [2])
        self.assertEqual(asked, 1)

    def test_nothing_conflicts(self) -> None:
        picked, _ = self.pick([pr(1, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_unknown_then_conflicting_is_picked_after_asking_again(self) -> None:
        picked, asked = self.pick([pr(1, "UNKNOWN")], [pr(1, "CONFLICTING")])
        self.assertEqual(picked, [1])
        self.assertEqual(asked, 2)

    def test_unknown_then_clean_is_not_picked(self) -> None:
        picked, _ = self.pick([pr(1, "UNKNOWN")], [pr(1, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_still_unknown_at_the_end_is_left_out(self) -> None:
        picked, asked = self.pick([pr(1, "UNKNOWN"), pr(2, "CONFLICTING")], attempts=3)
        self.assertEqual(picked, [2])
        self.assertEqual(asked, 3)

    def test_a_pr_settled_early_is_not_asked_about_again(self) -> None:
        # #2 turns clean on the second ask, but it was settled conflicting on the first.
        picked, _ = self.pick([pr(1, "UNKNOWN"), pr(2, "CONFLICTING")], [pr(1, "CONFLICTING"), pr(2, "MERGEABLE")])
        self.assertEqual(picked, [1, 2])

    def test_ready_for_human_is_skipped(self) -> None:
        picked, _ = self.pick([pr(1, "CONFLICTING", "ready-for-human"), pr(2, "CONFLICTING", "enhancement")])
        self.assertEqual(picked, [2])

    def test_a_fork_is_skipped(self) -> None:
        picked, _ = self.pick([pr(1, "CONFLICTING", fork=True), pr(2, "CONFLICTING")])
        self.assertEqual(picked, [2])


if __name__ == "__main__":
    unittest.main()
