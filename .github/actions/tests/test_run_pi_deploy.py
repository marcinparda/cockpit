"""Tests for the run-pi-deploy local action (.github/actions/run-pi-deploy/).

The action's script talks to the Pi through `ssh` and `scp`. Each test puts fake ones on PATH
that run the command locally with HOME set to a throwaway directory, which stands in for the Pi,
and reads the result back from there: what the deploy script received, the files left behind.

Run: make actions-test
"""

import os
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "run-pi-deploy" / "run-pi-deploy.sh"

FAKE_SSH = """#!/usr/bin/env bash
# fake ssh: ssh [-o opt] host command; the command runs locally with HOME = the fake Pi.
[ -f "$FAKE_PI/unreachable" ] && [[ "${*: -1}" == "if [ -f"* ]] && exit 255
while [ "$1" = -o ]; do shift 2; done
shift
cd "$FAKE_PI/home" && HOME="$FAKE_PI/home" exec bash -c "$1"
"""

FAKE_SCP = """#!/usr/bin/env bash
# fake scp: scp -q src host:dest; dest is relative to the fake Pi's home, as with real scp.
[ "$1" = -q ] && shift
while [ "$1" = -o ]; do shift 2; done
cp "$1" "$FAKE_PI/home/${2#*:}"
"""

# Writes what it got to $FAKE_PI/received, then does what $FAKE_PI/behaviour says.
DEPLOY_SCRIPT = """#!/usr/bin/env bash
{ for name in $(cat "$FAKE_PI/names"); do printf '%s=<%s>\\n' "$name" "${!name}"; done; } > "$FAKE_PI/received-$$"
echo "deploy output $DEPLOY_TAG"
[ -f "$FAKE_PI/hold-$DEPLOY_TAG" ] && while [ -f "$FAKE_PI/hold-$DEPLOY_TAG" ]; do sleep 0.05; done
echo "$DEPLOY_TAG start $(date +%s.%N)" >> "$FAKE_PI/order"
sleep "${DEPLOY_SLEEP:-0}"
echo "$DEPLOY_TAG end $(date +%s.%N)" >> "$FAKE_PI/order"
exit "${DEPLOY_EXIT:-0}"
"""


class RunPiDeployTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.pi = root / "pi"
        self.home = self.pi / "home"
        (self.home / "deployment-scripts").mkdir(parents=True)
        bin_dir = root / "bin"
        bin_dir.mkdir()
        for name, body in (("ssh", FAKE_SSH), ("scp", FAKE_SCP)):
            (bin_dir / name).write_text(body)
            (bin_dir / name).chmod(0o755)
        deploy = self.home / "deployment-scripts" / "deploy.sh"
        deploy.write_text(DEPLOY_SCRIPT)
        deploy.chmod(0o755)
        self.bin = bin_dir
        self.runner_tmp = root / "runner-tmp"
        self.runner_tmp.mkdir()

    def start(self, variables: dict[str, str], tag: str = "a", **env: str) -> subprocess.Popen[str]:
        (self.pi / "names").write_text(" ".join(variables))
        full = {
            "PATH": f"{self.bin}:{os.environ['PATH']}",
            "FAKE_PI": str(self.pi),
            "TMPDIR": str(self.runner_tmp),
            "PI_HOST": "pi",
            "PI_SCRIPT": "deployment-scripts/deploy.sh",
            "PI_VARIABLES": " ".join(variables),
            "PI_POLL_INTERVAL": "0.1",
            "PI_TIMEOUT": "20",
            "DEPLOY_TAG": tag,
            **variables,
            **env,
        }
        return subprocess.Popen(["bash", str(SCRIPT)], env=full, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def run_deploy(self, variables: dict[str, str] | None = None, **env: str) -> subprocess.CompletedProcess[str]:
        proc = self.start(variables or {}, **env)
        out, _ = proc.communicate(timeout=60)
        return subprocess.CompletedProcess(proc.args, proc.returncode, out, "")

    def received(self) -> dict[str, str]:
        lines = [line for f in sorted(self.pi.glob("received-*")) for line in f.read_text().splitlines()]
        return dict(line.split("=", 1) for line in lines)

    def left_on_pi(self) -> list[str]:
        return sorted(p.name for p in (self.home / ".deploy").iterdir() if p.name != "lock")

    def test_values_reach_the_script_unchanged(self) -> None:
        tricky = {
            "QUOTE": "it's",
            "DOUBLE": 'say "hi"',
            "DOLLAR": "$HOME ${PATH} $(whoami)",
            "TICK": "`whoami`",
            "BACKSLASH": "a\\b\\n",
            "SPACES": "  two  spaces  ",
            "EMPTY": "",
        }
        result = self.run_deploy(tricky)
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertEqual(self.received(), {k: f"<{v}>" for k, v in tricky.items()})

    def test_newlines_reach_the_script_unchanged(self) -> None:
        result = self.run_deploy({"KEY": "-----BEGIN-----\nline two\n\nend\n"})
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertEqual((next(self.pi.glob("received-*"))).read_text(), "KEY=<-----BEGIN-----\nline two\n\nend\n>\n")

    def test_failing_script_fails_the_step_and_prints_the_last_50_log_lines(self) -> None:
        (self.home / "deployment-scripts" / "deploy.sh").write_text(
            '#!/usr/bin/env bash\nfor i in $(seq 1 80); do echo "line $i"; done\nexit 3\n'
        )
        result = self.run_deploy()
        self.assertEqual(result.returncode, 1)
        self.assertIn("exit 3", result.stdout)
        self.assertIn("line 80", result.stdout)
        self.assertIn("line 31", result.stdout)
        self.assertNotIn("line 30\n", result.stdout)

    def test_no_secret_value_in_the_output_or_a_command_line(self) -> None:
        log = self.pi / "commands"
        wrapper = self.bin / "ssh"
        real = wrapper.read_text()
        wrapper.write_text(real.replace("cd ", f'echo "$@" >> {log}; cd ', 1))
        result = self.run_deploy({"SECRET": "hunter2-very-secret"})
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertNotIn("hunter2", result.stdout)
        self.assertTrue(log.read_text())
        self.assertNotIn("hunter2", log.read_text())

    def test_nothing_is_left_behind_after_success_and_after_failure(self) -> None:
        for code in ("0", "1"):
            with self.subTest(exit=code):
                self.run_deploy({"SECRET": "s"}, DEPLOY_EXIT=code)
                self.assertEqual(self.left_on_pi(), [])
                self.assertEqual(list(self.runner_tmp.iterdir()), [])
                self.assertEqual(
                    subprocess.run(["flock", "-n", str(self.home / ".deploy" / "lock"), "true"]).returncode, 0
                )

    def test_env_file_is_private_from_the_start(self) -> None:
        proc = self.start({"SECRET": "s"}, tag="held")
        (self.pi / "hold-held").touch()  # the script waits, so the env file exists until it is released
        try:
            deadline = time.time() + 10
            while not list((self.home / ".deploy").glob("*.env")) and time.time() < deadline:
                time.sleep(0.05)
            (env_file,) = (self.home / ".deploy").glob("*.env")
            self.assertEqual(env_file.stat().st_mode & 0o777, 0o600)
            self.assertEqual((self.home / ".deploy").stat().st_mode & 0o777, 0o700)
        finally:
            (self.pi / "hold-held").unlink()
            proc.communicate(timeout=60)

    def test_two_deploys_started_together_run_one_at_a_time_and_each_reports_its_own_exit(self) -> None:
        first = self.start({}, tag="one", DEPLOY_SLEEP="1", DEPLOY_EXIT="1")
        second = self.start({}, tag="two", DEPLOY_SLEEP="1", DEPLOY_EXIT="0")
        out_first, _ = first.communicate(timeout=60)
        out_second, _ = second.communicate(timeout=60)
        self.assertEqual((first.returncode, second.returncode), (1, 0), out_first + out_second)
        events = [line.split() for line in (self.pi / "order").read_text().splitlines()]
        self.assertEqual(sorted(e[0] for e in events), ["one", "one", "two", "two"])
        # Sorted by time, a start is always followed by the same deploy's end: no overlap.
        events.sort(key=lambda e: float(e[2]))
        self.assertEqual([e[0] for e in events[0:2]], [events[0][0]] * 2)
        self.assertEqual([e[0] for e in events[2:4]], [events[2][0]] * 2)
        self.assertEqual(self.left_on_pi(), [])

    def test_a_deploy_that_finds_the_lock_taken_waits_and_then_runs(self) -> None:
        (self.home / ".deploy").mkdir()
        lock = subprocess.Popen(["flock", str(self.home / ".deploy" / "lock"), "sleep", "1.5"])
        self.addCleanup(lock.wait)
        time.sleep(0.2)
        result = self.run_deploy({}, tag="late")
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertIn("waiting", result.stdout)
        self.assertTrue((self.pi / "order").exists())

    def test_timeout_while_waiting_for_the_lock_says_so(self) -> None:
        (self.home / ".deploy").mkdir()
        lock = subprocess.Popen(["flock", str(self.home / ".deploy" / "lock"), "sleep", "4"])
        self.addCleanup(lock.wait)
        time.sleep(0.2)
        result = self.run_deploy({}, PI_TIMEOUT="1")
        self.assertEqual(result.returncode, 1)
        self.assertIn("still waiting for the lock", result.stdout)
        lock.wait()
        time.sleep(0.5)  # the deploy was not dropped: it ran after the lock freed
        self.assertTrue((self.pi / "order").exists())

    def test_timeout_while_running_says_so(self) -> None:
        result = self.run_deploy({}, PI_TIMEOUT="1", DEPLOY_SLEEP="3")
        self.assertEqual(result.returncode, 1)
        self.assertIn("still running", result.stdout)

    def test_an_unreachable_pi_during_polling_does_not_end_the_wait(self) -> None:
        (self.pi / "unreachable").touch()
        proc = self.start({}, DEPLOY_SLEEP="0")
        time.sleep(1)
        self.assertIsNone(proc.poll())
        (self.pi / "unreachable").unlink()
        out, _ = proc.communicate(timeout=60)
        self.assertEqual(proc.returncode, 0, out)
        self.assertIn("unreachable", out)

    def test_invalid_variable_name_fails_before_anything_reaches_the_pi(self) -> None:
        result = self.run_deploy(PI_VARIABLES="BAD;NAME")
        self.assertEqual(result.returncode, 1)
        self.assertIn("Invalid variable name: BAD;NAME", result.stdout)
        self.assertFalse((self.home / ".deploy").exists())

    def test_unset_variable_fails_before_anything_reaches_the_pi(self) -> None:
        result = self.run_deploy(PI_VARIABLES="NOT_SET")
        self.assertEqual(result.returncode, 1)
        self.assertIn("Variable NOT_SET is not set", result.stdout)
        self.assertFalse((self.home / ".deploy").exists())

    def test_a_launch_that_never_starts_fails_and_leaves_nothing_on_the_pi(self) -> None:
        pi_side = self.bin / "pi-side-broken.sh"
        pi_side.write_text("exit 0\n")
        script = self.bin / "copy.sh"
        script.write_text(SCRIPT.read_text().replace('"$(dirname "${BASH_SOURCE[0]}")/pi-side.sh"', f'"{pi_side}"'))
        (self.pi / "names").write_text("")
        env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "FAKE_PI": str(self.pi), "PI_HOST": "pi",
               "PI_SCRIPT": "deployment-scripts/deploy.sh", "PI_POLL_INTERVAL": "0.2", "PI_START_GRACE": "2", "TMPDIR": str(self.runner_tmp)}
        result = subprocess.run(["bash", str(script)], env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 1)
        self.assertIn("never started", result.stderr)
        self.assertEqual(self.left_on_pi(), [])

    def test_every_ssh_and_scp_call_sets_a_connect_timeout_and_keepalive(self) -> None:
        log = self.pi / "argv"
        for name in ("ssh", "scp"):
            path = self.bin / name
            path.write_text(path.read_text().replace("\n", f'\necho "$@" >> {log}\n', 1))
        self.assertEqual(self.run_deploy().returncode, 0)
        calls = log.read_text().splitlines()
        self.assertGreater(len(calls), 3)
        for call in calls:
            with self.subTest(call=call[:60]):
                for option in ("ConnectTimeout=", "ServerAliveInterval=", "ServerAliveCountMax="):
                    self.assertIn(option, call)

    def test_a_daemon_left_behind_by_the_script_does_not_hold_the_lock(self) -> None:
        (self.home / "deployment-scripts" / "deploy.sh").write_text(
            "#!/usr/bin/env bash\n(sleep 5 >/dev/null 2>&1 &)\nexit 0\n"
        )
        result = self.run_deploy()
        self.assertEqual(result.returncode, 0, result.stdout)
        self.assertEqual(
            subprocess.run(["flock", "-n", str(self.home / ".deploy" / "lock"), "true"]).returncode, 0
        )

    def test_an_existing_deploy_directory_is_made_private(self) -> None:
        (self.home / ".deploy").mkdir(mode=0o755)
        self.assertEqual(self.run_deploy().returncode, 0)
        self.assertEqual((self.home / ".deploy").stat().st_mode & 0o777, 0o700)


if __name__ == "__main__":
    unittest.main()
