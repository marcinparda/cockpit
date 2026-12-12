"""Tests for the claude-final-message local action's script
(.github/actions/claude-final-message/claude_final_message.py).

Each test writes an execution file shaped like claude-code-action's (a JSON list of Agent SDK
messages) and reads back what the script prints. No network.

Run: make actions-test
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "claude-final-message" / "claude_final_message.py"


def result(text: object, *, is_error: bool = False) -> dict[str, object]:
    """A `result` message the way the SDK writes it."""
    return {"type": "result", "subtype": "success", "is_error": is_error, "result": text}


class ClaudeFinalMessageTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.file = Path(tmp.name) / "claude-execution-output.json"

    def final_message(self, content: object | None = None, *, raw: str | None = None) -> str:
        if raw is not None:
            self.file.write_text(raw)
        elif content is not None:
            self.file.write_text(json.dumps(content))
        run = subprocess.run([sys.executable, str(SCRIPT), str(self.file)], capture_output=True, text=True, check=False)
        self.assertEqual(run.returncode, 0, run.stderr)
        return run.stdout.rstrip("\n")

    def test_quotes_the_last_result_line_by_line(self) -> None:
        messages = [
            {"type": "system", "subtype": "init"},
            {"type": "assistant", "message": {"content": []}},
            result("Stopping: PR #316 overlaps.\n\nIt changes `libs/habits/ui`."),
        ]
        self.assertEqual(
            self.final_message(messages), "> Stopping: PR #316 overlaps.\n>\n> It changes `libs/habits/ui`."
        )

    def test_uses_the_last_of_several_results(self) -> None:
        self.assertEqual(self.final_message([result("first"), result("second")]), "> second")

    def test_quotes_an_error_result_too(self) -> None:
        self.assertEqual(self.final_message([result("Tests kept failing.", is_error=True)]), "> Tests kept failing.")

    def test_cuts_a_long_message(self) -> None:
        printed = self.final_message([result("a" * 5000)])
        self.assertEqual(printed, "> " + "a" * 3000 + " …(cut)")

    def test_prints_nothing_without_result_text(self) -> None:
        for messages in ([], [{"type": "assistant"}], [result(None)], [result("   ")], {"type": "result"}):
            with self.subTest(messages=messages):
                self.assertEqual(self.final_message(messages), "")

    def test_prints_nothing_for_a_missing_or_broken_file(self) -> None:
        self.assertEqual(self.final_message(), "")
        self.assertEqual(self.final_message(raw="{not json"), "")


if __name__ == "__main__":
    unittest.main()
