"""Tests for the langfuse-trace local action's driver (.github/actions/langfuse-trace/send_transcripts.py).

Each test builds a fake Claude config dir and runs the driver with a stub hook that records the
Stop hook payloads it gets, so no Langfuse SDK or network is needed.

Run: make actions-test
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "langfuse-trace" / "send_transcripts.py"

STUB_HOOK = """
import json, os, sys
payload = json.loads(sys.stdin.read())
rows = open(payload["transcript_path"], encoding="utf-8").read().splitlines()
with open(os.environ["STUB_RECORD"], "a", encoding="utf-8") as f:
    f.write(json.dumps({"payload": payload, "rows": [json.loads(r) for r in rows]}) + "\\n")
"""


class SendTranscriptsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.home = self.root / "home"
        self.config = self.home / ".claude"
        self.hook = self.root / "stub_hook.py"
        self.hook.write_text(STUB_HOOK, encoding="utf-8")
        self.record = self.root / "record.jsonl"

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def run_driver(self, *args: str) -> subprocess.CompletedProcess[str]:
        env = {**os.environ, "HOME": str(self.home), "STUB_RECORD": str(self.record)}
        env.pop("CLAUDE_CONFIG_DIR", None)
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--hook", str(self.hook), *args],
            capture_output=True, text=True, env=env, check=False,
        )

    def calls(self) -> list[dict]:
        if not self.record.exists():
            return []
        return [json.loads(line) for line in self.record.read_text(encoding="utf-8").splitlines()]

    def write_transcript(self, relative: str) -> Path:
        path = self.config / "projects" / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"type": "user", "message": {"content": "hi"}}) + "\n", encoding="utf-8")
        return path

    def test_sends_each_session_transcript_but_not_subagent_ones(self) -> None:
        main = self.write_transcript("-home-runner-work-cockpit/abc-123.jsonl")
        self.write_transcript("-home-runner-work-cockpit/abc-123/subagents/agent-1.jsonl")

        result = self.run_driver()

        self.assertEqual(result.returncode, 0)
        self.assertEqual(
            [c["payload"] for c in self.calls()],
            [{"session_id": "abc-123", "transcript_path": str(main)}],
        )
        self.assertIn("Sent 1 session(s) from the transcripts", result.stdout)

    def test_falls_back_to_the_execution_file_with_the_prompt_as_user_message(self) -> None:
        execution_file = self.root / "execution.json"
        execution_file.write_text(json.dumps([
            {"type": "system", "subtype": "init", "session_id": "sdk-1"},
            {"type": "assistant", "message": {"id": "m1", "content": [{"type": "text", "text": "done"}]}},
            {"type": "result", "subtype": "success", "session_id": "sdk-1"},
        ]), encoding="utf-8")

        result = self.run_driver("--execution-file", str(execution_file), "--prompt", "/implement-issue 7")

        self.assertEqual(result.returncode, 0)
        [call] = self.calls()
        self.assertEqual(call["payload"]["session_id"], "sdk-1")
        self.assertEqual([r["type"] for r in call["rows"]], ["user", "assistant"])
        self.assertEqual(call["rows"][0]["message"]["content"], "/implement-issue 7")
        self.assertIn("from the execution file", result.stdout)

    def test_does_nothing_without_transcript_or_usable_execution_file(self) -> None:
        bad = self.root / "execution.json"
        bad.write_text("not json", encoding="utf-8")

        for args in ((), ("--execution-file", str(bad)), ("--execution-file", str(self.root / "missing.json"))):
            with self.subTest(args=args):
                result = self.run_driver(*args)
                self.assertEqual(result.returncode, 0)
                self.assertIn("nothing sent to Langfuse", result.stdout)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
