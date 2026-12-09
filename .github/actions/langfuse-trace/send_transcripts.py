"""Send the Claude Code sessions of a CI run to Langfuse with langfuse_hook.py.

Runs once after the Claude step instead of a Stop hook, so local sessions (which have their own
user-level hook) are never traced twice. Each session transcript under
`<config dir>/projects/*/<session id>.jsonl` is fed to the hook the way a Stop hook payload would
be. Subagent transcripts (one directory deeper) are left out, as the local hook leaves them out.

When no transcript exists, it falls back to claude-code-action's execution file (the session's SDK
messages as one JSON list), written as a transcript the hook can read. The SDK doesn't echo the
prompt, so `--prompt` becomes the turn's user message.

Prints counts only, never transcript content: Actions logs on a public repo are public.
Always exits 0: tracing must never fail a run.

Usage: send_transcripts.py --hook <langfuse_hook.py> [--execution-file <path>] [--prompt <text>]
"""

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path


def config_dir() -> Path:
    return Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")


def find_transcripts(root: Path) -> list[Path]:
    return sorted(p for p in (root / "projects").glob("*/*.jsonl") if p.is_file())


def execution_file_transcript(execution_file: Path, prompt: str, out_dir: Path) -> tuple[str, Path] | None:
    try:
        messages = json.loads(execution_file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(messages, list):
        return None
    messages = [m for m in messages if isinstance(m, dict)]
    session_id = next((m["session_id"] for m in messages if m.get("session_id")), None)
    rows = [m for m in messages if m.get("type") in ("user", "assistant")]
    if not session_id or not rows:
        return None
    if prompt:
        rows.insert(0, {"type": "user", "message": {"role": "user", "content": prompt}})
    path = out_dir / f"{session_id}.jsonl"
    path.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
    return session_id, path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--hook", required=True)
    parser.add_argument("--execution-file", default="")
    parser.add_argument("--prompt", default="")
    args = parser.parse_args()

    sessions = [(p.stem, p) for p in find_transcripts(config_dir())]
    source = "transcripts"
    if not sessions and args.execution_file:
        fallback = execution_file_transcript(Path(args.execution_file), args.prompt, Path(tempfile.mkdtemp()))
        if fallback:
            sessions = [fallback]
            source = "execution file"
    if not sessions:
        print("No Claude Code transcript or execution file found; nothing sent to Langfuse.")
        return 0

    for session_id, path in sessions:
        payload = json.dumps({"session_id": session_id, "transcript_path": str(path)})
        subprocess.run([sys.executable, args.hook], input=payload, text=True, check=False)
    print(f"Sent {len(sessions)} session(s) from the {source} to Langfuse.")

    # The hook logs only turn counts and error types, never content.
    log = Path.home() / ".claude" / "state" / "langfuse_hook.log"
    if log.exists():
        print(log.read_text(encoding="utf-8", errors="replace").strip())
    return 0


if __name__ == "__main__":
    sys.exit(main())
