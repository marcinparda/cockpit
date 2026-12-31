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
  5) echo '{"title":"Weekly follow-up triage 2026-12-21","author":{"login":"app/github-actions"}}' ;;
  7) echo '{"title":"Weekly follow-up triage 2026-12-21","author":{"login":"someone-else"}}' ;;
  *) echo '{"title":"Architecture drift","author":{"login":"app/github-actions"}}' ;;
esac
"""


MARK = "python3 .github/actions/mark-item/mark_item.py pr:1 done 5 --text "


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

    def test_weekly_title_by_another_author_is_not_a_weekly_issue(self) -> None:
        self.assertEqual(self.bash("gh issue edit 7 --body-file f"), 2)
        self.assertEqual(self.bash("gh issue close 7"), 2)
        self.assertEqual(self.bash("gh issue close 5"), 0)

    def test_indirection_is_blocked(self) -> None:
        self.assertEqual(self.bash("gh issue close $(echo 6)"), 2)
        self.assertEqual(self.bash("gh issue close 5 $(echo 6)"), 2)
        self.assertEqual(self.bash("bash -c 'gh issue close 6'"), 2)
        self.assertEqual(self.bash("gh issue create --title 'fix bash `eval`' --body-file $RUNNER_TEMP/f"), 0)
        self.assertEqual(self.bash("gh issue list --search eval"), 0)
        self.assertEqual(self.bash(MARK + "'run `gh issue` in bash'"), 0)

    def test_separators_inside_quotes_are_text(self) -> None:
        mark = MARK
        for text in ("a; b", "x | y", "a || b", "a && b", "a\nb", "a & b"):
            self.assertEqual(self.bash(f"{mark}'{text}'"), 0, text)
            self.assertEqual(self.bash(f'{mark}"{text}"'), 0, text)
        self.assertEqual(self.bash(f"{mark}'it\\'s; fine'"), 2)  # open quote after the escaped one
        self.assertEqual(self.bash(f'{mark}"say \\"a; b\\""'), 0)

    def test_forbidden_after_marking_is_blocked(self) -> None:
        mark = MARK
        for sep in (";", "|", "||", "&&", "&", "\n"):
            self.assertEqual(self.bash(f"{mark}'a; b' {sep} gh issue close 6"), 2, sep)
            self.assertEqual(self.bash(f"{mark}'a' {sep} gh issue close 6"), 2, sep)
            self.assertEqual(self.bash(f"{mark}'a' {sep} gh issue close 5"), 0, sep)

    def test_shell_constructs_cannot_hide_a_forbidden_command(self) -> None:
        for command in (
            'echo "$(gh issue close 6)"',
            "echo \"it's $(gh issue close 6) it's\"",
            "echo \"it's `gh issue close 6` it's\"",
            "gh issue \\\nclose 6",
            "echo $'\\'' ; gh issue close 6 ; echo '",
            "(gh issue close 6)",
            "{ gh issue close 6; }",
            "FOO=1 gh issue close 6",
            "if true; then gh issue close 6; fi",
        ):
            self.assertEqual(self.bash(command), 2, command)
        self.assertEqual(self.bash("gh issue close \\\n5"), 0)
        self.assertEqual(self.bash("(gh issue close 5)"), 0)
        self.assertEqual(self.bash("gh issue create --title t --body \"$(cat f)\""), 0)
        self.assertEqual(self.bash("gh issue view 6 2>&1"), 0)

    def test_known_ways_around_the_guard_are_blocked(self) -> None:
        for command in (
            "gh -R marcinparda/cockpit issue close 6",
            "gh --repo marcinparda/cockpit issue close 6",
            "gh --hostname github.com issue close 6",
            "/usr/bin/gh issue close 6",
            ">/dev/null gh issue close 6",
            "2>/dev/null gh issue close 6",
            "> out.txt gh issue close 6",
            "timeout 30 gh issue close 6",
            "timeout -k 5 -s KILL 30 gh issue close 6",
            "time gh issue close 6",
            "nohup gh issue close 6",
            "env -u FOO BAR=1 gh issue close 6",
            "nice -n 5 timeout 3 gh issue close 6",
            "g=gh; $g issue close 6",
            "g=gh && ${g} issue close 6",
            '"$g" issue close 6',
            "GH_REPO=other/repo gh issue close 5",
            "gh issue close 5 --repo other/repo",
            "echo $(g''h issue close 6)",
            "echo $(gh  -R x issue close 6)",
            "echo 6 | xargs gh issue close",
            "bash script.sh",
            "bash $RUNNER_TEMP/close.sh",
            "sh -c 'gh  issue close 6'",
            "source close.sh",
            "./close.sh",
            "$RUNNER_TEMP/close.sh",
            "gh issue",
            "gh issue develop 6",
            "env -S 'gh issue close 6'",
            "find . -exec gh issue close 6 \\;",
            "find . -exec sh -c 'gh issue close 6' \\;",
            "busybox sh -c 'gh issue close 6'",
            "flock /tmp/x gh issue close 6",
            "watch gh issue close 6",
            "python3 -c \"import os; os.system('gh issue close 6')\"",
            "python3 close.py",
            "perl -e 'system(q(gh issue close 6))'",
            "function f { gh issue close 6; }; f",
            "trap 'gh issue close 6' EXIT",
            "gh alias set x 'issue close 6'",
            "export GH_REPO=other/repo",
            "gh issue edit 5 https://github.com/marcinparda/cockpit/issues/6 --add-label x",
            "gh issue edit 5 other/repo#6",
        ):
            self.assertEqual(self.bash(command), 2, command)

    def test_what_a_normal_run_needs_passes(self) -> None:
        for command in (
            "gh pr list --state merged --base master --json number",
            "gh pr view 3 --json body,comments",
            "gh issue list --state all --search 'Weekly follow-up triage in:title'",
            "gh issue view 6 --json body,comments",
            "gh -R marcinparda/cockpit issue view 6",
            "gh issue create --title t --body-file f",
            "gh issue edit 5 --body-file f",
            "gh issue close 5",
            "timeout 30 gh issue view 5",
            "gh issue view 6 2>/dev/null",
            "git ls-files | head",
            MARK + "'text'",
        ):
            self.assertEqual(self.bash(command), 0, command)

    def test_unbalanced_quotes_block(self) -> None:
        self.assertEqual(self.bash("echo 'abc"), 2)
        self.assertEqual(self.bash('echo "abc'), 2)

    def test_bad_input_blocks(self) -> None:
        result = subprocess.run([sys.executable, str(SCRIPT)], input="nope", capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)

    def test_create_and_reads_are_allowed(self) -> None:
        self.assertEqual(self.bash("gh issue create --title t --body-file f"), 0)
        self.assertEqual(self.bash("gh issue view 6"), 0)
        self.assertEqual(self.bash("git log --oneline"), 0)


if __name__ == "__main__":
    unittest.main()
