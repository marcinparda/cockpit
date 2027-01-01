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
import json, os, re, sys
args = sys.argv[1:]
if args[:2] == ["pr", "view"]:
    print(json.dumps({"headRefOid": "sha" + args[2]}))
elif args[0] == "api":
    url = args[-1]
    files = re.search(r"pulls/(\\d+)/files", url)
    contents = re.search(r"contents/(.+)\\?ref=(.+)$", url)
    answers = json.load(open(os.environ["FAKE_API"]))
    if files:
        print(json.dumps([answers["files"].get(files.group(1), [])]))
    else:
        path, ref = contents.groups()
        answer = answers["contents"][path + "@" + ref]
        print(answer if isinstance(answer, str) else json.dumps(answer))
else:
    listings = json.load(open(os.environ["FAKE_LISTINGS"]))
    counter = os.environ["FAKE_COUNTER"]
    asked = int(open(counter).read()) if os.path.exists(counter) else 0
    open(counter, "w").write(str(asked + 1))
    print(json.dumps(listings[min(asked, len(listings) - 1)]))
"""

VERSIONS = "cockpit-api/alembic/versions"


def migration(revision: str, down: str | tuple[str, ...] | None) -> str:
    return f'revision: str = "{revision}"\ndown_revision: str | tuple[str, ...] | None = {down!r}\n'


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
        # master has the chain a -> b; the API answers for the migration files below.
        self.api: dict[str, dict[str, object]] = {
            "files": {},
            "contents": {
                f"{VERSIONS}@master": [
                    {"name": "a_first.py", "path": f"{VERSIONS}/a_first.py"},
                    {"name": "b_second.py", "path": f"{VERSIONS}/b_second.py"},
                    {"name": "env.pyc", "path": f"{VERSIONS}/env.pyc"},
                ],
                f"{VERSIONS}/a_first.py@master": migration("a", None),
                f"{VERSIONS}/b_second.py@master": migration("b", "a"),
            },
        }

    def add_migration(self, number: int, revision: str, down: str | tuple[str, ...], status: str = "added") -> None:
        path = f"{VERSIONS}/{revision}_new.py"
        files = self.api["files"].setdefault(str(number), [])  # type: ignore[attr-defined]
        files.append({"filename": path, "status": status})
        self.api["contents"][f"{path}@sha{number}"] = migration(revision, down)  # type: ignore[index]

    def pick(self, *listings: list[dict[str, object]], attempts: int = 3) -> tuple[list[int], int]:
        (self.dir / "listings.json").write_text(json.dumps(list(listings)))
        (self.dir / "api.json").write_text(json.dumps(self.api))
        env = {
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "FAKE_LISTINGS": str(self.dir / "listings.json"),
            "FAKE_COUNTER": str(self.dir / "counter"),
            "FAKE_API": str(self.dir / "api.json"),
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

    def test_a_clean_pr_whose_migration_leaves_a_second_head_is_picked(self) -> None:
        self.add_migration(1, "c", "a")  # branches off a, but master moved on to b
        picked, _ = self.pick([pr(1, "MERGEABLE")])
        self.assertEqual(picked, [1])

    def test_a_clean_pr_whose_migration_follows_the_head_is_left_alone(self) -> None:
        self.add_migration(1, "c", "b")
        picked, _ = self.pick([pr(1, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_a_clean_pr_without_a_migration_is_left_alone(self) -> None:
        self.api["files"]["1"] = [{"filename": "docs/AGENTS.md", "status": "added"}]  # type: ignore[index]
        picked, _ = self.pick([pr(1, "MERGEABLE"), pr(2, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_a_clean_pr_that_only_edits_a_migration_is_left_alone(self) -> None:
        self.add_migration(1, "c", "a", status="modified")
        picked, _ = self.pick([pr(1, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_a_pr_is_not_picked_for_two_heads_master_already_has(self) -> None:
        self.api["contents"][f"{VERSIONS}/x_other.py@master"] = migration("x", "a")  # type: ignore[index]
        self.api["contents"][f"{VERSIONS}@master"].append({"name": "x_other.py", "path": f"{VERSIONS}/x_other.py"})  # type: ignore[attr-defined]
        self.add_migration(1, "c", "b")
        picked, _ = self.pick([pr(1, "MERGEABLE")])
        self.assertEqual(picked, [])

    def test_a_clean_fork_or_ready_for_human_pr_with_a_second_head_is_skipped(self) -> None:
        self.add_migration(1, "c", "a")
        self.add_migration(2, "d", "a")
        picked, _ = self.pick([pr(1, "MERGEABLE", fork=True), pr(2, "MERGEABLE", "ready-for-human")])
        self.assertEqual(picked, [])

    def test_a_pr_with_an_unparsable_migration_does_not_stop_the_others(self) -> None:
        self.add_migration(1, "c", "a")
        self.api["contents"][f"{VERSIONS}/c_new.py@sha1"] = "revision = (\n"  # type: ignore[index]
        picked, _ = self.pick([pr(1, "MERGEABLE"), pr(2, "CONFLICTING")])
        self.assertEqual(picked, [2])

    def test_heads_in_counts_the_heads_of_a_local_directory(self) -> None:
        versions = self.dir / "versions"
        versions.mkdir()
        (versions / "a.py").write_text(migration("a", None))
        (versions / "b.py").write_text(migration("b", "a"))
        (versions / "c.py").write_text(migration("c", "a"))
        done = subprocess.run(
            [sys.executable, "-I", str(SCRIPT), "--heads-in", str(versions)], capture_output=True, text=True, check=True
        )
        self.assertEqual(done.stdout.strip(), "2")


if __name__ == "__main__":
    unittest.main()
