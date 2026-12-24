"""Tests for the marking script (.github/actions/mark-item/mark_item.py).

Each test runs the script with a fake `gh` first on PATH. The fake answers GET with the item a
test sets and logs the PATCH body, so the tests read back the request the script sent. No network.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "mark-item" / "mark_item.py"

FAKE_GH = """#!/usr/bin/env bash
echo "$*" >> "$FAKE_GH_LOG"
case "$*" in
  *--method\\ PATCH*) cat > "$FAKE_PATCH_BODY" ;;
  *) cat "$FAKE_ITEM" ;;
esac
"""


class MarkItemTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        fake = self.dir / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)
        self.log = self.dir / "gh.log"
        self.patch = self.dir / "patch.json"
        self.item = self.dir / "item.json"

    def run_script(self, body: str, text: str, kind: str = "done", author: str = "WalleMP", location: str = "pr:7"):
        self.item.write_text(json.dumps({"user": {"login": author}, "body": body}))
        env = {
            **os.environ,
            "PATH": f"{self.dir}:{os.environ['PATH']}",
            "FAKE_GH_LOG": str(self.log),
            "FAKE_PATCH_BODY": str(self.patch),
            "FAKE_ITEM": str(self.item),
        }
        return subprocess.run(
            [sys.executable, str(SCRIPT), location, kind, "12", "--text", text, "--repo", "o/r"],
            env=env,
            capture_output=True,
            text=True,
        )

    def sent_body(self) -> str:
        return json.loads(self.patch.read_text())["body"]

    def test_each_mark_kind(self) -> None:
        marks = {
            "done": " - done ✅ (#12)",
            "left-as-is": " - done ✅ (left as is, #12)",
            "wont-fix": " - won't fix 🚫 (#12)",
        }
        for kind, mark in marks.items():
            with self.subTest(kind=kind):
                result = self.run_script("Intro\n- Fix the thing\n", "Fix the thing", kind)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.sent_body(), f"Intro\n- Fix the thing{mark}\n")

    def test_table_row_stays_valid(self) -> None:
        body = "| # | Finding | Where |\n|---|---|---|\n| 1 | Rename the helper | `a.py` |\n"
        result = self.run_script(body, "Rename the helper")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(
            self.sent_body(),
            "| # | Finding | Where |\n|---|---|---|\n| 1 | Rename the helper - done ✅ (#12) | `a.py` |\n",
        )

    def test_list_line(self) -> None:
        result = self.run_script("**Follow-up**\n- one\n- two\n", "two", location="comment:5")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.sent_body(), "**Follow-up**\n- one\n- two - done ✅ (#12)\n")
        self.assertIn("repos/o/r/issues/comments/5", self.log.read_text())

    def test_plain_prose_keeps_every_other_character(self) -> None:
        body = "Follow-up: move the filter to deploy-apps.sh, later.\r\n\r\nMore  text\t.\n"
        result = self.run_script(body, "move the filter to deploy-apps.sh")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(
            self.sent_body(),
            "Follow-up: move the filter to deploy-apps.sh - done ✅ (#12), later.\r\n\r\nMore  text\t.\n",
        )

    def test_already_marked_does_nothing(self) -> None:
        for marked in (
            "- fix it - done ✅ (#3)\n",
            "- fix it - done ✅ (left as is, #3)\n",
            "- fix it - won't fix 🚫 (#3)\n",
        ):
            with self.subTest(marked=marked):
                self.patch.unlink(missing_ok=True)
                result = self.run_script(marked, "fix it", "wont-fix")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertFalse(self.patch.exists())

    def test_missing_text_is_refused(self) -> None:
        result = self.run_script("- something else\n", "fix it")
        self.assertEqual(result.returncode, 1)
        self.assertFalse(self.patch.exists())

    def test_ambiguous_text_is_refused(self) -> None:
        result = self.run_script("- fix it\n- fix it\n", "fix it")
        self.assertEqual(result.returncode, 1)
        self.assertIn("2 times", result.stderr)
        self.assertFalse(self.patch.exists())

    def test_marked_twin_makes_the_text_ambiguous(self) -> None:
        result = self.run_script("- fix it - done ✅ (#3)\n- fix it\n", "fix it")
        self.assertEqual(result.returncode, 1)
        self.assertFalse(self.patch.exists())

    def test_other_author_is_refused(self) -> None:
        result = self.run_script("- fix it\n", "fix it", author="marcinparda")
        self.assertEqual(result.returncode, 1)
        self.assertIn("author", result.stderr)
        self.assertFalse(self.patch.exists())

    def test_bad_location_is_a_usage_error(self) -> None:
        result = self.run_script("- fix it\n", "fix it", location="issue:1")
        self.assertEqual(result.returncode, 2)


if __name__ == "__main__":
    unittest.main()
