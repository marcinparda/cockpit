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

HOOK = Path(__file__).resolve().parents[1] / "langfuse-trace" / "langfuse_hook.py"

FAKE_LANGFUSE = """
import contextlib, json, os
class _Span:
    def __init__(self, name, kw):
        self.rec = {"name": name, **kw}
        self._otel_span = None
        _ALL.append(self.rec)
    def update(self, **kw): self.rec.update(kw)
    def end(self, **kw): pass
_ALL = []
class _Tracer:
    def start_span(self, name, start_time=None): return name
class Langfuse:
    def __init__(self, **kw):
        self._otel_tracer = _Tracer()
    def _create_observation_from_otel_span(self, otel_span, as_type, **kw):
        return _Span(otel_span, {"as_type": as_type, **kw})
    def flush(self):
        with open(os.environ["FAKE_RECORD"], "w", encoding="utf-8") as f:
            json.dump(_ALL, f)
    def shutdown(self): pass
@contextlib.contextmanager
def propagate_attributes(**kw): yield
"""

FAKE_OTEL_TRACE = """
import contextlib
@contextlib.contextmanager
def use_span(span, end_on_exit=False): yield
"""


class ErrorObservationsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        fake = self.root / "fake"
        (fake / "langfuse").mkdir(parents=True)
        (fake / "langfuse" / "__init__.py").write_text(FAKE_LANGFUSE, encoding="utf-8")
        (fake / "opentelemetry").mkdir()
        (fake / "opentelemetry" / "__init__.py").write_text("", encoding="utf-8")
        (fake / "opentelemetry" / "trace.py").write_text(FAKE_OTEL_TRACE, encoding="utf-8")
        self.fake = fake
        self.record = self.root / "observations.json"

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def tool_observations(self, results: list[dict]) -> dict[str, dict]:
        rows = [{"type": "user", "message": {"role": "user", "content": "go"}, "timestamp": "2026-01-01T00:00:00Z"}]
        uses = [{"type": "tool_use", "id": f"t{i}", "name": r.pop("tool"), "input": {}} for i, r in enumerate(results)]
        rows.append({"type": "assistant", "message": {"id": "m1", "role": "assistant", "model": "x", "content": uses},
                     "timestamp": "2026-01-01T00:00:01Z"})
        blocks = [{"type": "tool_result", "tool_use_id": f"t{i}", **r} for i, r in enumerate(results)]
        rows.append({"type": "user", "message": {"role": "user", "content": blocks}, "timestamp": "2026-01-01T00:00:02Z"})
        rows.append({"type": "assistant", "message": {"id": "m2", "role": "assistant", "model": "x",
                     "content": [{"type": "text", "text": "done"}]}, "timestamp": "2026-01-01T00:00:03Z"})
        transcript = self.root / "t.jsonl"
        transcript.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
        env = {**os.environ, "HOME": str(self.root / "home"), "PYTHONPATH": str(self.fake),
               "TRACE_TO_LANGFUSE": "true", "LANGFUSE_PUBLIC_KEY": "pk", "LANGFUSE_SECRET_KEY": "sk",
               "FAKE_RECORD": str(self.record)}
        payload = json.dumps({"session_id": "s1", "transcript_path": str(transcript)})
        subprocess.run([sys.executable, str(HOOK)], input=payload, text=True, env=env, check=True, capture_output=True)
        observations = json.loads(self.record.read_text(encoding="utf-8"))
        return {o["name"]: o for o in observations if o["name"].startswith("Tool: ")}

    def test_failed_result_is_error_level_with_a_status_message(self) -> None:
        obs = self.tool_observations([{"tool": "Bash", "content": "boom", "is_error": True}])["Tool: Bash"]
        self.assertEqual(obs["level"], "ERROR")
        self.assertTrue(obs["status_message"])

    def test_successful_result_keeps_the_default_level(self) -> None:
        obs = self.tool_observations([
            {"tool": "Read", "content": "ok"},
            {"tool": "Edit", "content": "ok", "is_error": False},
        ])
        self.assertNotIn("level", obs["Tool: Read"])
        self.assertNotIn("level", obs["Tool: Edit"])

    def test_failed_result_records_the_server_trace_id(self) -> None:
        body = json.dumps({"error": {"code": "not_found", "message": "bad", "details": {"trace_id": "abc123"}}})
        obs = self.tool_observations([
            {"tool": "mcp__cockpit__x", "content": [{"type": "text", "text": body}], "is_error": True},
        ])["Tool: mcp__cockpit__x"]
        self.assertEqual(obs["level"], "ERROR")
        self.assertEqual(obs["metadata"]["server_trace_id"], "abc123")

    def test_failed_result_without_a_trace_id_is_still_error(self) -> None:
        obs = self.tool_observations([
            {"tool": "mcp__cockpit__x", "content": '{"details": "none"}', "is_error": True},
        ])["Tool: mcp__cockpit__x"]
        self.assertEqual(obs["level"], "ERROR")
        self.assertNotIn("server_trace_id", obs["metadata"])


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
