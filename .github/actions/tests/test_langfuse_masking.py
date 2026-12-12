"""Tests for the Langfuse hook's export-time masker (mask_otel_spans) in langfuse_hook.py.

The masker is fed synthetic span snapshots, so no Langfuse SDK or network is needed.

Run: make actions-test
"""

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import types
import unittest
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

HOOK = Path(__file__).resolve().parents[1] / "langfuse-trace" / "langfuse_hook.py"


def load_hook() -> Any:
    stubs = {"langfuse": types.ModuleType("langfuse"), "opentelemetry": types.ModuleType("opentelemetry")}
    stubs["langfuse"].Langfuse = object  # type: ignore[attr-defined]
    stubs["langfuse"].propagate_attributes = None  # type: ignore[attr-defined]
    stubs["opentelemetry"].trace = types.ModuleType("opentelemetry.trace")  # type: ignore[attr-defined]
    saved = {k: sys.modules.get(k) for k in stubs}
    sys.modules.update(stubs)
    try:
        spec = importlib.util.spec_from_file_location("langfuse_hook_under_test", HOOK)
        assert spec and spec.loader
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        for k, v in saved.items():
            if v is None:
                sys.modules.pop(k, None)
            else:
                sys.modules[k] = v


hook = load_hook()


@dataclass(frozen=True)
class Ident:
    trace_id: str
    span_id: str


@dataclass(frozen=True)
class Span:
    name: str
    attributes: dict
    parent_span_id: Optional[str] = None


@dataclass(frozen=True)
class Params:
    spans: dict


def mask(*spans: Span) -> list[dict]:
    """Returns, per span, its attributes after applying the returned patch."""
    idents = [Ident("t", f"s{i}") for i in range(len(spans))]
    result = hook.mask_otel_spans(params=Params(dict(zip(idents, spans))))
    patches = result.span_patches if result else {}
    out = []
    for ident, span in zip(idents, spans):
        attrs = dict(span.attributes)
        patch = patches.get(ident)
        if patch:
            attrs.update(patch.set_attributes)
        out.append(attrs)
    return out


def tool_span(name: str, inp: Any, out: Any) -> Span:
    return Span(f"Tool: {name}", {
        "langfuse.observation.type": "tool",
        "langfuse.observation.input": json.dumps(inp),
        "langfuse.observation.output": json.dumps(out),
        "langfuse.observation.metadata.tool_name": name,
        "langfuse.observation.metadata.tool_id": "toolu_1",
    })


SENSITIVE = [
    "mcp__cockpit__actual_get_transactions", "mcp__cockpit__brain_read_note", "mcp__cockpit__vikunja_list_tasks",
    "mcp__cockpit__get_cv_base_preset", "mcp__cockpit__preview_cv_preset", "mcp__cockpit__save_cv_preset",
    "mcp__cockpit__search_company",
]


class SensitiveToolsTest(unittest.TestCase):
    def test_tool_span_content_is_redacted_but_identity_kept(self) -> None:
        for name in SENSITIVE:
            with self.subTest(tool=name):
                [attrs] = mask(tool_span(name, {"q": "secret note"}, "payee Biedronka 12.50"))
                self.assertEqual(json.loads(attrs["langfuse.observation.input"]), "[REDACTED]")
                self.assertEqual(json.loads(attrs["langfuse.observation.output"]), "[REDACTED]")
                self.assertEqual(attrs["langfuse.observation.metadata.tool_name"], name)
                self.assertEqual(attrs["langfuse.observation.metadata.tool_id"], "toolu_1")

    def test_generation_output_tool_calls_are_redacted_per_call(self) -> None:
        output = {"role": "assistant", "content": "ok", "tool_calls": [
            {"id": "a", "name": "mcp__cockpit__brain_read_note", "input": {"path": "diary.md"}},
            {"id": "b", "name": "Bash", "input": {"command": "ls"}},
        ]}
        [attrs] = mask(Span("Claude Generation 1", {"langfuse.observation.output": json.dumps(output)}))
        calls = json.loads(attrs["langfuse.observation.output"])["tool_calls"]
        self.assertEqual(calls[0], {"id": "a", "name": "mcp__cockpit__brain_read_note", "input": "[REDACTED]"})
        self.assertEqual(calls[1], {"id": "b", "name": "Bash", "input": {"command": "ls"}})

    def test_generation_input_tool_results_are_redacted_per_result(self) -> None:
        inp = {"role": "tool", "tool_results": [
            {"tool_use_id": "a", "tool_name": "mcp__cockpit__actual_get_accounts", "output": "balance 100"},
            {"tool_use_id": "b", "tool_name": "Read", "output": "file body"},
        ]}
        [attrs] = mask(Span("Claude Generation 2", {"langfuse.observation.input": json.dumps(inp)}))
        results = json.loads(attrs["langfuse.observation.input"])["tool_results"]
        self.assertEqual(results[0], {"tool_use_id": "a", "tool_name": "mcp__cockpit__actual_get_accounts", "output": "[REDACTED]"})
        self.assertEqual(results[1]["output"], "file body")

    def test_non_sensitive_tools_keep_content(self) -> None:
        [attrs] = mask(tool_span("Bash", {"command": "ls"}, "file.txt"))
        self.assertEqual(json.loads(attrs["langfuse.observation.input"]), {"command": "ls"})
        self.assertEqual(json.loads(attrs["langfuse.observation.output"]), "file.txt")

    def test_is_sensitive_tool(self) -> None:
        self.assertTrue(all(hook.is_sensitive_tool(n) for n in SENSITIVE))
        for name in ("Bash", "Read", "mcp__cockpit__get_cv_other", "mcp__cockpit__actual", "brain_read"):
            self.assertFalse(hook.is_sensitive_tool(name), name)


class PatternTest(unittest.TestCase):
    def test_pii_in_prompt_reply_and_tool_content_is_replaced(self) -> None:
        text = ("mail jan.kowalski@example.com call +48 600 123 456 or 600-123-456, "
                "IBAN PL61 1090 1014 0000 0712 1981 2874, card 4111 1111 1111 1111, "
                "ghp_abcdefghijklmnopqrstuvwxyz0123456789, github_pat_11ABCDEFG0abcdefghijklmnop, "
                "sk-ant-api03-abcdefghijklmnop, pk-lf-12345678-abcd, sk-lf-12345678-abcd, "
                "Authorization: Bearer abcdefghijklmnop1234")
        [root, tool] = mask(
            Span("Claude Code - Turn 1", {"langfuse.trace.input": json.dumps({"role": "user", "content": text})}),
            tool_span("Bash", {"command": text}, text),
        )
        for value in (root["langfuse.trace.input"], tool["langfuse.observation.input"], tool["langfuse.observation.output"]):
            for secret in ("kowalski", "600 123", "600-123", "1090 1014", "4111", "ghp_", "github_pat_", "sk-ant", "pk-lf", "sk-lf", "abcdefghijklmnop1234"):
                self.assertNotIn(secret, value)
            for placeholder in ("[EMAIL]", "[PHONE]", "[IBAN]", "[CARD]", "[TOKEN]"):
                self.assertIn(placeholder, value)

    def test_ordinary_text_is_not_mangled(self) -> None:
        text = ("id 123e4567-e89b-12d3-a456-426614174000 at 2026-01-01T10:20:30Z version 4.18.0 "
                "count 42 ts 1767225600000000000 task-list risk-assessment-for-everyone 2026-12-12 phone-less")
        [attrs] = mask(Span("x", {"langfuse.observation.output": json.dumps(text), "langfuse.observation.usage_details": '{"input": 1234, "output": 56}'}))
        self.assertEqual(attrs["langfuse.observation.output"], json.dumps(text))
        self.assertEqual(attrs["langfuse.observation.usage_details"], '{"input": 1234, "output": 56}')

    def test_non_json_attribute_is_pattern_masked(self) -> None:
        [attrs] = mask(Span("x", {"langfuse.observation.output": "not json {{ me@example.com"}))
        self.assertEqual(attrs["langfuse.observation.output"], "not json {{ [EMAIL]")

    def test_metadata_and_tags_are_masked(self) -> None:
        [attrs] = mask(Span("x", {"langfuse.observation.metadata.note": "me@example.com", "langfuse.trace.tags": ("a", "me@example.com")}))
        self.assertEqual(attrs["langfuse.observation.metadata.note"], "[EMAIL]")
        self.assertEqual(list(attrs["langfuse.trace.tags"]), ["a", "[EMAIL]"])

    def test_nothing_to_mask_returns_none(self) -> None:
        span = Span("x", {"langfuse.observation.output": json.dumps("hello")})
        self.assertIsNone(hook.mask_otel_spans(params=Params({Ident("t", "s"): span})))


FAKE_LANGFUSE = """
import contextlib, json, os
class Langfuse:
    def __init__(self, **kw):
        with open(os.environ["FAKE_RECORD"], "w", encoding="utf-8") as f:
            json.dump({"kwargs": sorted(kw), "masker": getattr(kw.get("mask_otel_spans"), "__name__", None)}, f)
    def flush(self): pass
    def shutdown(self): pass
@contextlib.contextmanager
def propagate_attributes(**kw): yield
"""


class ClientWiringTest(unittest.TestCase):
    def test_client_is_built_with_the_masker(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            fake = root / "fake"
            (fake / "langfuse").mkdir(parents=True)
            (fake / "langfuse" / "__init__.py").write_text(FAKE_LANGFUSE, encoding="utf-8")
            (fake / "opentelemetry").mkdir()
            (fake / "opentelemetry" / "__init__.py").write_text("", encoding="utf-8")
            (fake / "opentelemetry" / "trace.py").write_text("", encoding="utf-8")
            transcript = root / "t.jsonl"
            transcript.write_text(json.dumps({"type": "user", "message": {"role": "user", "content": "hi"}}) + "\n", encoding="utf-8")
            record = root / "rec.json"
            env = {**os.environ, "HOME": str(root / "home"), "PYTHONPATH": str(fake), "TRACE_TO_LANGFUSE": "true",
                   "LANGFUSE_PUBLIC_KEY": "pk", "LANGFUSE_SECRET_KEY": "sk", "FAKE_RECORD": str(record)}
            payload = json.dumps({"session_id": "s1", "transcript_path": str(transcript)})
            subprocess.run([sys.executable, str(HOOK)], input=payload, text=True, env=env, check=True, capture_output=True)
            seen = json.loads(record.read_text(encoding="utf-8"))
            self.assertIn("mask_otel_spans", seen["kwargs"])
            self.assertEqual(seen["masker"], "mask_otel_spans")


if __name__ == "__main__":
    unittest.main()
