"""Tests for the quality gate tooling (docs/standards/global/quality-gate.md).

Each piece is driven through its own interface: scripts/check.sh (the project selection
behind `make check`) and the pre-push hook run in throwaway git repos whose stub Makefile
only reports what ran; the Claude Code hook scripts get sample hook JSON on stdin.

Run: make gate-test
"""

import importlib.util
import json
import os
import subprocess
import tempfile
import time
import unittest
from pathlib import Path
from types import ModuleType

REPO = Path(__file__).resolve().parents[2]
CHECK_SH = REPO / "scripts" / "check.sh"
GITHOOKS = REPO / ".githooks"
HOOKS = REPO / ".claude" / "hooks"

# Stands in for the root Makefile under the pre-push hook: `make check` says it ran and
# fails when the FAIL marker file exists.
PRE_PUSH_MAKEFILE = """\
check:
\t@echo "ran make check"
\t@echo "git env: [$$GIT_DIR$$GIT_WORK_TREE$$GIT_INDEX_FILE]"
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
check-reservations-demo:
\t@echo "ran check-reservations-demo BASE=$(BASE)"
\t@test ! -e FAIL_DEMO
standards-check:
\t@echo "standards checks ran"
\t@test ! -e FAIL_STANDARDS
"""


def run(
    cmd: list[str], cwd: Path, env: dict[str, str] | None = None, stdin: str = ""
) -> subprocess.CompletedProcess[str]:
    # Under the pre-push hook git exports GIT_DIR; inherited, it points git at the wrong repo.
    if env is None:
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    return subprocess.run(cmd, cwd=cwd, env=env, input=stdin, capture_output=True, text=True)


def isolated_env(home: Path) -> dict[str, str]:
    """The caller's environment minus anything that would leak the real repo or make run into a test."""
    leaky = ("MAKEFLAGS", "MAKELEVEL", "MFLAGS")
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") and k not in leaky}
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

    def __init__(self, tmp: Path, makefile: str) -> None:
        self.path = tmp / "repo"
        self.env = isolated_env(tmp)
        self.path.mkdir()
        self.git("init", "-q", "-b", "master")
        self.write(".gitignore", "*.log\n")
        self.write("Makefile", makefile)
        self.write("cockpit-api/main.py", "x = 1\n")
        self.write("cockpit-app/main.ts", "export const x = 1;\n")
        self.write("reservations-demo/main.py", "x = 1\n")
        self.write("docs/notes.md", "# Notes\n")
        self.commit("base")
        self.base = self.git("rev-parse", "HEAD").stdout.strip()

    def git(self, *args: str) -> subprocess.CompletedProcess[str]:
        result = run(["git", *args], cwd=self.path, env=self.env)
        if result.returncode != 0 and args[0] not in ("push",):
            raise AssertionError(f"git {' '.join(args)} failed: {result.stderr}")
        return result

    def write(self, rel: str, text: str) -> None:
        path = self.path / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def commit(self, message: str = "change") -> None:
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)


def make_temp_dir(test: unittest.TestCase) -> Path:
    tmp = tempfile.TemporaryDirectory()
    test.addCleanup(tmp.cleanup)
    return Path(tmp.name)


class MakeCheckProjectSelectionTest(unittest.TestCase):
    """scripts/check.sh: `make check` runs a project's checks only when that project changed."""

    def setUp(self) -> None:
        self.repo = TempRepo(make_temp_dir(self), STUB_MAKEFILE)

    def check(self, base: str | None = None) -> subprocess.CompletedProcess[str]:
        return run([str(CHECK_SH), base or self.repo.base], cwd=self.repo.path, env=self.repo.env)

    def assertRan(self, result: subprocess.CompletedProcess[str], *targets: str) -> None:
        ran = [line.split()[1] for line in result.stdout.splitlines() if line.startswith("ran ")]
        self.assertEqual(ran, list(targets), result.stdout + result.stderr)

    def test_branch_identical_to_base_runs_nothing_and_passes(self):
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertRan(result)
        skipped = [line for line in result.stdout.splitlines() if "skipping" in line]
        self.assertEqual(len(skipped), 3, result.stdout)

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

    def test_a_demo_change_runs_only_the_demo_checks(self):
        self.repo.write("reservations-demo/main.py", "x = 2\n")
        self.repo.commit()
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertRan(result, "check-reservations-demo")

    def test_a_failing_demo_check_fails_the_run(self):
        self.repo.write("reservations-demo/main.py", "x = 2\n")
        (self.repo.path / "FAIL_DEMO").touch()
        self.assertNotEqual(self.check().returncode, 0)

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

    def test_standards_checks_run_whatever_changed(self):
        for change in (None, "cockpit-api/main.py"):
            with self.subTest(change=change):
                if change:
                    self.repo.write(change, "x = 3\n")
                result = self.check()
                self.assertEqual(result.stdout.count("standards checks ran"), 1, result.stdout)

    def test_a_failing_standards_check_fails_the_run(self):
        (self.repo.path / "FAIL_STANDARDS").touch()
        result = self.check()
        self.assertNotEqual(result.returncode, 0)

    def test_a_base_that_is_not_a_commit_fails_with_a_message(self):
        result = self.check(base="no-such-ref")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("no-such-ref", result.stderr)
        self.assertRan(result)


class PrePushHookTest(unittest.TestCase):
    """.githooks/pre-push: `git push` runs `make check` and is rejected when it fails."""

    def setUp(self) -> None:
        tmp = make_temp_dir(self)
        self.repo = TempRepo(tmp, PRE_PUSH_MAKEFILE)
        self.remote = tmp / "remote.git"
        run(["git", "init", "-q", "--bare", str(self.remote)], cwd=tmp, env=self.repo.env)
        self.repo.git("remote", "add", "origin", str(self.remote))
        self.repo.git("push", "-q", "origin", "master")
        self.repo.git("config", "core.hooksPath", str(GITHOOKS))

    def push(self, *args: str) -> subprocess.CompletedProcess[str]:
        result = self.repo.git("push", *args)
        result.output = result.stdout + result.stderr
        return result

    def remote_has(self, branch: str) -> bool:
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

    def test_check_runs_without_the_hook_git_env_from_a_worktree(self):
        # git exports GIT_DIR to hooks; passed on to `make check`, the gate tests' throwaway
        # repos would act on the real repo (it once set core.bare=true there).
        worktree = self.repo.path.parent / "worktree"
        self.repo.git("worktree", "add", "-q", "-b", "wt", str(worktree))
        (worktree / "docs").mkdir(exist_ok=True)
        (worktree / "docs" / "wt.md").write_text("# Worktree\n")
        run(["git", "add", "-A"], cwd=worktree, env=self.repo.env)
        run(["git", "commit", "-qm", "wt"], cwd=worktree, env=self.repo.env)
        result = run(["git", "push", "origin", "HEAD:refs/heads/wt"], cwd=worktree, env=self.repo.env)
        output = result.stdout + result.stderr
        self.assertEqual(result.returncode, 0, output)
        self.assertIn("git env: []", output)

    def test_deleting_a_remote_branch_skips_the_checks(self):
        self.push("origin", "HEAD:refs/heads/feature")
        (self.repo.path / "FAIL").touch()
        result = self.push("origin", "--delete", "feature")
        self.assertEqual(result.returncode, 0, result.output)
        self.assertNotIn("ran make check", result.output)
        self.assertFalse(self.remote_has("feature"))


class SessionStartHookTest(unittest.TestCase):
    """.claude/hooks/set-git-hooks-path.sh: point the clone at the checked-in hooks."""

    def setUp(self) -> None:
        self.tmp = make_temp_dir(self)

    def run_hook(self, project_dir: Path) -> subprocess.CompletedProcess[str]:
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

    def decide(self, command: str, tool: str = "Bash") -> subprocess.CompletedProcess[str]:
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
            "timeout 600 git push --no-verify",
            "env git push --no-verify",
            "env FOO=1 git push --no-verify",
            "command git push --no-verify",
            "nohup git push --no-verify",
            "sudo git push --no-verify",
            'bash -lc "git push --no-verify"',
            "sh -ec 'git push --no-verify'",
            "echo feature | xargs -n1 git push --no-verify origin",
            "sudo -u root git push --no-verify",
            "timeout -s KILL 600 git push --no-verify",
            "time -p git push --no-verify",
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
            "timeout 600 git push",
            "env FOO=1 git push -u origin HEAD",
            "sudo -u root git push",
            "time -p git push -n",
            "bash -lc 'git push'",
            "echo feature | xargs -n1 git push origin",
        ]:
            with self.subTest(command):
                result = self.decide(command)
                self.assertEqual((result.returncode, result.stderr), (0, ""))

    def test_ignores_other_tools(self):
        result = self.decide("git push --no-verify", tool="Read")
        self.assertEqual(result.returncode, 0)


class IssueAssigneeGuardHookTest(unittest.TestCase):
    """.claude/hooks/block-assigned-issue-create.py: Claude cannot create an issue that is already assigned."""

    def decide(self, command: str, tool: str = "Bash") -> subprocess.CompletedProcess[str]:
        payload = {"hook_event_name": "PreToolUse", "tool_name": tool, "tool_input": {"command": command}}
        return run(["python3", str(HOOKS / "block-assigned-issue-create.py")], cwd=REPO, stdin=json.dumps(payload))

    def test_blocks_issue_create_with_an_assignee_and_says_why(self):
        for command in [
            'gh issue create --title "t" --body-file b.md --label ready-for-agent --assignee marcinparda',
            'gh issue create --assignee=marcinparda -t "t" -b "b"',
            'gh issue create -a marcinparda -t "t" -b "b"',
            'gh issue create -a@me -t "t" -b "b"',
            'gh issue new -t "t" -b "b" --assignee @me',
            'u1=$(gh issue create -t "t" -F b.md --assignee marcinparda)',
            'cd repo && gh issue create -t "t" -b "b" -a me',
            "bash -lc 'gh issue create -t t -b b --assignee me'",
            'env GH_REPO=x gh issue create -t "t" -b "b" --assignee me',
            "/usr/bin/gh issue create -t t -b b --assignee me",
        ]:
            with self.subTest(command):
                result = self.decide(command)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn("--assignee", result.stderr)
                self.assertIn("pickup run", result.stderr)

    def test_allows_unassigned_issues_claims_and_pr_assignees(self):
        for command in [
            'gh issue create --title "t" --body-file b.md --label ready-for-agent',
            'gh issue create -t "-a title that starts with -a" -b "b"',
            'gh issue create -t "t" --body "mentions --assignee in the body"',
            "gh issue edit 12 --add-assignee @me",
            "gh issue edit 12 --remove-assignee marcinparda",
            'gh pr create --base master --title "t" --body-file b.md --assignee marcinparda',
            "gh pr edit 3 --add-assignee marcinparda",
            "gh issue list --assignee '*'",
            "echo gh issue create --assignee me",
        ]:
            with self.subTest(command):
                result = self.decide(command)
                self.assertEqual((result.returncode, result.stderr), (0, ""))

    def test_ignores_other_tools(self):
        result = self.decide("gh issue create -t t -b b --assignee me", tool="Read")
        self.assertEqual(result.returncode, 0)


FORMAT_HOOK = HOOKS / "format-edited-file.py"
HAVE_APP_DEPS = (REPO / "cockpit-app" / "node_modules" / ".bin" / "prettier").exists()


def load_hook(path: Path) -> ModuleType:
    """Import a hook script as a module (its filename has dashes, so a plain import cannot)."""
    spec = importlib.util.spec_from_file_location(path.stem.replace("-", "_"), path)
    assert spec is not None and spec.loader is not None, path
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# Find ruff the way the hook does, so a Poetry-managed venv counts too.
HAVE_API_DEPS = load_hook(FORMAT_HOOK).find_ruff() is not None


def edit_event(path: Path, tool: str = "Edit") -> str:
    return json.dumps({"hook_event_name": "PostToolUse", "tool_name": tool, "tool_input": {"file_path": str(path)}})


class FormatHookTest(unittest.TestCase):
    """.claude/hooks/format-edited-file.py: format and lint the file Claude just edited.

    Uses the real Prettier, ESLint and ruff on scratch files inside the repo, removed afterwards.
    """

    def edit(
        self, path: Path, tool: str = "Edit", hook: Path = FORMAT_HOOK, cwd: Path = REPO
    ) -> subprocess.CompletedProcess[str]:
        return run(["python3", str(hook)], cwd=cwd, stdin=edit_event(path, tool))

    def scratch(self, rel: str, text: str, root: Path = REPO) -> Path:
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        self.addCleanup(path.unlink, missing_ok=True)
        return path

    @unittest.skipUnless(HAVE_APP_DEPS, "cockpit-app dependencies not installed")
    def test_formats_an_edited_tsx_file(self):
        path = self.scratch("cockpit-app/libs/shared/utils/src/gate-scratch.tsx", 'export const x = "a"\n')
        result = self.edit(path, tool="Write")
        self.assertEqual((result.returncode, result.stderr), (0, ""))
        self.assertEqual(path.read_text(), "export const x = 'a';\n")

    @unittest.skipUnless(HAVE_APP_DEPS, "cockpit-app dependencies not installed")
    def test_reports_eslint_errors_it_cannot_fix(self):
        text = "export function f() {\n  debugger;\n}\n"
        path = self.scratch("cockpit-app/libs/shared/utils/src/gate-scratch.ts", text)
        result = self.edit(path)
        self.assertEqual(result.returncode, 2)
        self.assertIn("no-debugger", result.stderr)

    @unittest.skipUnless(HAVE_API_DEPS, "cockpit-api dependencies not installed")
    def test_formats_and_fixes_an_edited_py_file(self):
        path = self.scratch("cockpit-api/src/gate_scratch.py", "import os\nimport sys\nx = {'a':1}\nprint(sys.argv)\n")
        result = self.edit(path, tool="MultiEdit")
        self.assertEqual((result.returncode, result.stderr), (0, ""))
        self.assertEqual(path.read_text(), 'import sys\n\nx = {"a": 1}\nprint(sys.argv)\n')

    @unittest.skipUnless(HAVE_API_DEPS, "cockpit-api dependencies not installed")
    def test_reports_ruff_errors_it_cannot_fix(self):
        path = self.scratch("cockpit-api/src/gate_scratch.py", "def f():\n    return undefined_name\n")
        result = self.edit(path)
        self.assertEqual(result.returncode, 2)
        self.assertIn("F821", result.stderr)

    def test_leaves_files_outside_both_projects_alone(self):
        text = "#  Title\n\n\n\nbody\n"
        path = self.scratch("docs/gate-scratch.md", text)
        result = self.edit(path)
        self.assertEqual((result.returncode, result.stdout, result.stderr), (0, "", ""))
        self.assertEqual(path.read_text(), text)

    def test_leaves_ignored_files_alone(self):
        text = 'export function f() { debugger; return "x" }\n'
        path = self.scratch("cockpit-app/tmp/gate-scratch.ts", text)  # git- and prettier-ignored
        result = self.edit(path)
        self.assertEqual((result.returncode, result.stdout, result.stderr), (0, "", ""))
        self.assertEqual(path.read_text(), text)

    def test_missing_tooling_never_blocks(self):
        # A copy of the hook in a clone without node_modules or a Python env.
        root = make_temp_dir(self) / "clone"
        hook = self.scratch(".claude/hooks/format-edited-file.py", FORMAT_HOOK.read_text(), root=root)
        run(["git", "init", "-q"], cwd=root, env=isolated_env(root.parent))
        for rel, text in [("cockpit-app/x.tsx", 'export const x = "a"\n'), ("cockpit-api/x.py", "x = {'a':1}\n")]:
            with self.subTest(rel):
                path = self.scratch(rel, text, root=root)
                result = self.edit(path, hook=hook, cwd=root)
                self.assertEqual(result.returncode, 0, result.stderr)
                note = json.loads(result.stdout)["systemMessage"]
                self.assertNotIn("\n", note)
                self.assertIn("make ", note)  # names the install command
                self.assertEqual(path.read_text(), text)


if __name__ == "__main__":
    unittest.main()
