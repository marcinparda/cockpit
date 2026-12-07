"""Tests for the quality gate tooling (docs/standards/global/quality-gate.md).

Each piece is driven through its own interface: scripts/check.sh (the project selection
behind `make check`) and the pre-push hook run in throwaway git repos whose stub Makefile
only reports what ran; the Claude Code hook scripts get sample hook JSON on stdin.

Run: make gate-test
"""

import json
import os
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CHECK_SH = REPO / "scripts" / "check.sh"
GITHOOKS = REPO / ".githooks"
HOOKS = REPO / ".claude" / "hooks"

# Stands in for the root Makefile under the pre-push hook: `make check` says it ran and
# fails when the FAIL marker file exists.
PRE_PUSH_MAKEFILE = """\
check:
\t@echo "ran make check"
\t@test ! -e FAIL
"""

# Stands in for the root Makefile: each project target only says that it ran, and
# fails when its FAIL_* marker file exists.
STUB_MAKEFILE = """\
check-api:
\t@echo "ran check-api BASE=$(BASE)"
\t@test ! -e FAIL_API
check-app:
\t@echo "ran check-app BASE=$(BASE)"
\t@test ! -e FAIL_APP
"""


def run(cmd, cwd, env=None, stdin=""):
    return subprocess.run(cmd, cwd=cwd, env=env, input=stdin, capture_output=True, text=True)


def isolated_env(home):
    """The caller's environment minus anything that would leak the real repo or make run into a test."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") and k not in ("MAKEFLAGS", "MAKELEVEL", "MFLAGS")}
    env.update(
        HOME=str(home),
        GIT_CONFIG_NOSYSTEM="1",
        GIT_AUTHOR_NAME="gate-test",
        GIT_AUTHOR_EMAIL="gate-test@example.com",
        GIT_COMMITTER_NAME="gate-test",
        GIT_COMMITTER_EMAIL="gate-test@example.com",
    )
    return env


class TempRepo:
    """A throwaway git repo shaped like this one: cockpit-api/, cockpit-app/ and a root Makefile."""

    def __init__(self, tmp, makefile):
        self.path = tmp / "repo"
        self.env = isolated_env(tmp)
        self.path.mkdir()
        self.git("init", "-q", "-b", "master")
        self.write(".gitignore", "*.log\n")
        self.write("Makefile", makefile)
        self.write("cockpit-api/main.py", "x = 1\n")
        self.write("cockpit-app/main.ts", "export const x = 1;\n")
        self.write("docs/notes.md", "# Notes\n")
        self.commit("base")
        self.base = self.git("rev-parse", "HEAD").stdout.strip()

    def git(self, *args):
        result = run(["git", *args], cwd=self.path, env=self.env)
        if result.returncode != 0 and args[0] not in ("push",):
            raise AssertionError(f"git {' '.join(args)} failed: {result.stderr}")
        return result

    def write(self, rel, text):
        path = self.path / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def commit(self, message="change"):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)


def make_temp_dir(test):
    tmp = tempfile.TemporaryDirectory()
    test.addCleanup(tmp.cleanup)
    return Path(tmp.name)


class MakeCheckProjectSelectionTest(unittest.TestCase):
    """scripts/check.sh: `make check` runs a project's checks only when that project changed."""

    def setUp(self):
        self.repo = TempRepo(make_temp_dir(self), STUB_MAKEFILE)

    def check(self, base=None):
        return run([str(CHECK_SH), base or self.repo.base], cwd=self.repo.path, env=self.repo.env)

    def assertRan(self, result, *targets):
        ran = [line.split()[1] for line in result.stdout.splitlines() if line.startswith("ran ")]
        self.assertEqual(ran, list(targets), result.stdout + result.stderr)

    def test_branch_identical_to_base_runs_nothing_and_passes(self):
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertRan(result)
        skipped = [line for line in result.stdout.splitlines() if "skipping" in line]
        self.assertEqual(len(skipped), 2, result.stdout)

    def test_committed_api_change_runs_only_the_api_checks(self):
        self.repo.write("cockpit-api/main.py", "x = 2\n")
        self.repo.commit()
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertRan(result, "check-api")

    def test_uncommitted_app_change_runs_only_the_app_checks(self):
        self.repo.write("cockpit-app/main.ts", "export const x = 2;\n")
        result = self.check()
        self.assertRan(result, "check-app")

    def test_untracked_file_counts_as_a_change(self):
        self.repo.write("cockpit-api/new_module.py", "y = 1\n")
        self.assertRan(self.check(), "check-api")

    def test_ignored_file_is_not_a_change(self):
        self.repo.write("cockpit-api/debug.log", "noise\n")
        self.assertRan(self.check())

    def test_change_outside_both_projects_runs_nothing(self):
        self.repo.write("docs/notes.md", "# Notes, edited\n")
        self.repo.commit()
        self.assertRan(self.check())

    def test_the_given_base_reaches_the_project_checks(self):
        self.repo.write("cockpit-app/main.ts", "export const x = 2;\n")
        self.repo.commit()
        older = self.repo.base
        self.repo.write("docs/notes.md", "# Notes, edited\n")
        self.repo.commit()
        result = self.check(base=older)
        self.assertIn(f"ran check-app BASE={older}", result.stdout)

    def test_base_after_the_change_does_not_see_it(self):
        self.repo.write("cockpit-api/main.py", "x = 2\n")
        self.repo.commit()
        head = self.repo.git("rev-parse", "HEAD").stdout.strip()
        self.assertRan(self.check(base=head))

    def test_a_failing_project_fails_the_run_after_both_projects_ran(self):
        self.repo.write("cockpit-api/main.py", "x = 2\n")
        self.repo.write("cockpit-app/main.ts", "export const x = 2;\n")
        (self.repo.path / "FAIL_API").touch()
        result = self.check()
        self.assertNotEqual(result.returncode, 0)
        self.assertRan(result, "check-api", "check-app")

    def test_a_base_that_is_not_a_commit_fails_with_a_message(self):
        result = self.check(base="no-such-ref")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("no-such-ref", result.stderr)
        self.assertRan(result)


class PrePushHookTest(unittest.TestCase):
    """.githooks/pre-push: `git push` runs `make check` and is rejected when it fails."""

    def setUp(self):
        tmp = make_temp_dir(self)
        self.repo = TempRepo(tmp, PRE_PUSH_MAKEFILE)
        self.remote = tmp / "remote.git"
        run(["git", "init", "-q", "--bare", str(self.remote)], cwd=tmp, env=self.repo.env)
        self.repo.git("remote", "add", "origin", str(self.remote))
        self.repo.git("push", "-q", "origin", "master")
        self.repo.git("config", "core.hooksPath", str(GITHOOKS))

    def push(self, *args):
        result = self.repo.git("push", *args)
        result.output = result.stdout + result.stderr
        return result

    def remote_has(self, branch):
        refs = run(["git", "branch", "--list", branch], cwd=self.remote, env=self.repo.env).stdout
        return bool(refs.strip())

    def test_failing_check_rejects_the_push_and_shows_its_output(self):
        self.repo.write("cockpit-api/main.py", "x = 2\n")
        self.repo.commit()
        (self.repo.path / "FAIL").touch()
        result = self.push("origin", "HEAD:refs/heads/feature")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ran make check", result.output)
        self.assertIn("make check failed", result.output)
        self.assertFalse(self.remote_has("feature"))

    def test_passing_check_lets_the_push_through(self):
        self.repo.write("docs/notes.md", "# Notes, edited\n")
        self.repo.commit()
        result = self.push("origin", "HEAD:refs/heads/feature")
        self.assertEqual(result.returncode, 0, result.output)
        self.assertIn("ran make check", result.output)
        self.assertTrue(self.remote_has("feature"))

    def test_deleting_a_remote_branch_skips_the_checks(self):
        self.push("origin", "HEAD:refs/heads/feature")
        (self.repo.path / "FAIL").touch()
        result = self.push("origin", "--delete", "feature")
        self.assertEqual(result.returncode, 0, result.output)
        self.assertNotIn("ran make check", result.output)
        self.assertFalse(self.remote_has("feature"))


class SessionStartHookTest(unittest.TestCase):
    """.claude/hooks/set-git-hooks-path.sh: point the clone at the checked-in hooks."""

    def setUp(self):
        self.tmp = make_temp_dir(self)

    def run_hook(self, project_dir):
        env = isolated_env(self.tmp)
        env["CLAUDE_PROJECT_DIR"] = str(project_dir)
        payload = json.dumps({"hook_event_name": "SessionStart", "source": "startup", "cwd": str(project_dir)})
        return run(["bash", str(HOOKS / "set-git-hooks-path.sh")], cwd=project_dir, env=env, stdin=payload)

    def test_points_core_hookspath_at_the_checked_in_hooks_quietly(self):
        repo = TempRepo(self.tmp, PRE_PUSH_MAKEFILE)
        repo.write(".githooks/pre-push", "#!/bin/sh\n")
        for _ in range(2):  # idempotent
            result = self.run_hook(repo.path)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, "")  # stdout would land in Claude's context
        self.assertEqual(repo.git("config", "--get-all", "core.hooksPath").stdout, ".githooks\n")

    def test_exits_zero_outside_a_git_repo(self):
        plain = self.tmp / "not-a-repo"
        plain.mkdir()
        started = time.monotonic()
        result = self.run_hook(plain)
        self.assertLess(time.monotonic() - started, 1)
        self.assertEqual((result.returncode, result.stdout), (0, ""))


class PushGuardHookTest(unittest.TestCase):
    """.claude/hooks/block-push-no-verify.py: Claude cannot skip the pre-push hook."""

    def decide(self, command, tool="Bash"):
        payload = {"hook_event_name": "PreToolUse", "tool_name": tool, "tool_input": {"command": command}}
        return run(["python3", str(HOOKS / "block-push-no-verify.py")], cwd=REPO, stdin=json.dumps(payload))

    def test_blocks_push_with_no_verify_and_says_why(self):
        for command in [
            "git push --no-verify",
            "git push -u origin HEAD --no-verify",
            "git -C /some/repo push --no-verify origin feature",
            "cd cockpit && git push --no-verify",
            "git status; git push --no-verif origin x",
            "bash -c 'git push --no-verify'",
        ]:
            with self.subTest(command):
                result = self.decide(command)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn("--no-verify", result.stderr)
                self.assertIn("make check", result.stderr)

    def test_allows_plain_push_and_dry_run(self):
        for command in [
            "git push",
            "git push -u origin HEAD",
            "git push -n",
            "git push --dry-run origin feature",
            "git push origin --delete feature",
            "git commit -m 'mention --no-verify in a message' && git push",
            "echo git push --no-verify",
            "git commit --no-verify -m wip",
        ]:
            with self.subTest(command):
                result = self.decide(command)
                self.assertEqual((result.returncode, result.stderr), (0, ""))

    def test_ignores_other_tools(self):
        result = self.decide("git push --no-verify", tool="Read")
        self.assertEqual(result.returncode, 0)


if __name__ == "__main__":
    unittest.main()
