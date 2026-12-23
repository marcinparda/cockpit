"""Tests for the triage guard hook (.github/actions/triage-guard/guard.py), with a fake `gh`.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "triage-guard" / "guard.py"

FAKE_GH = """#!/usr/bin/env bash
case "$3" in
  5) echo "Weekly follow-up triage 2026-12-21" ;;
  *) echo "Architecture drift" ;;
esac
"""


class GuardTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        fake = self.dir / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)
        (self.dir / "temp").mkdir()

    def run_guard(self, tool: str, tool_input: dict) -> int:
        env = {
            **os.environ,
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "RUNNER_TEMP": str(self.dir / "temp"),
        }
        result = subprocess.run(
            [sys.executable, str(SCRIPT)],
            input=json.dumps({"tool_name": tool, "tool_input": tool_input}),
            env=env,
            capture_output=True,
            text=True,
        )
        return result.returncode

    def bash(self, command: str) -> int:
        return self.run_guard("Bash", {"command": command})

    def test_write_only_in_temp(self) -> None:
        self.assertEqual(self.run_guard("Write", {"file_path": str(self.dir / "temp" / "body.md")}), 0)
        self.assertEqual(self.run_guard("Write", {"file_path": "docs/x.md"}), 2)
        self.assertEqual(self.run_guard("Write", {"file_path": str(self.dir / "temp" / ".." / "x")}), 2)

    def test_issue_edit_only_on_weekly_issues(self) -> None:
        self.assertEqual(self.bash("gh issue edit 5 --body-file f"), 0)
        self.assertEqual(self.bash("gh issue close 5"), 0)
        self.assertEqual(self.bash("gh issue edit 6 --body-file f"), 2)
        self.assertEqual(self.bash("gh issue close 6 && gh issue close 5"), 2)
        self.assertEqual(self.bash("gh issue edit --body-file f"), 2)

    def test_indirection_is_blocked(self) -> None:
        self.assertEqual(self.bash("gh issue close $(echo 6)"), 2)
        self.assertEqual(self.bash("gh issue close 5 $(echo 6)"), 2)
        self.assertEqual(self.bash("bash -c 'gh issue close 6'"), 2)
        self.assertEqual(self.bash("gh issue create --title 'fix bash `eval`' --body-file $RUNNER_TEMP/f"), 0)
        self.assertEqual(self.bash("gh issue list --search eval"), 0)
        self.assertEqual(self.bash("python3 mark_item.py pr:1 done 5 --text 'run `gh issue` in bash'"), 0)

    def test_bad_input_blocks(self) -> None:
        result = subprocess.run([sys.executable, str(SCRIPT)], input="nope", capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)

    def test_create_and_reads_are_allowed(self) -> None:
        self.assertEqual(self.bash("gh issue create --title t --body-file f"), 0)
        self.assertEqual(self.bash("gh issue view 6"), 0)
        self.assertEqual(self.bash("git log --oneline"), 0)


if __name__ == "__main__":
    unittest.main()
