"""Tests for the setup-pi-ssh local action (.github/actions/setup-pi-ssh/).

The action's script writes the SSH client files into a directory; each test runs it into a
throwaway one and reads the result back through OpenSSH itself: `ssh -G` for the effective
client config, `ssh-keygen -lf` for the pinned host key.

Run: make actions-test
"""

import os
import stat
import subprocess
import tempfile
import unittest
from pathlib import Path

ACTION = Path(__file__).resolve().parents[1] / "setup-pi-ssh"
SCRIPT = ACTION / "write-ssh-config.sh"
KNOWN_HOSTS = ACTION / "known_hosts"

PINNED_LINE = (
    "raspberry-pi ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFKPpUb+D5bNyP8i42Gm0mZ81xub4fs4eR4h4KxOHy9Y"
)
PINNED_FINGERPRINT = "SHA256:exSt1dKzX9oIb2laz/jJM6wohHLkAuZG1ehYiK56vvo"

HOST = "pi.tunnel.example.com"
USER = "deployer"
KEY = "-----BEGIN OPENSSH PRIVATE KEY-----\nnot-a-real-key\n-----END OPENSSH PRIVATE KEY-----"


def run(cmd: list[str], env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, env=env, capture_output=True, text=True)


class SetupPiSshTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ssh_dir = Path(tmp.name) / ".ssh"

    def write_config(self, **overrides: str) -> subprocess.CompletedProcess[str]:
        env = {"PATH": os.environ["PATH"], "PI_HOST": HOST, "PI_USER": USER, "PI_SSH_KEY": KEY}
        env.update(overrides)
        return run(["bash", str(SCRIPT), str(self.ssh_dir)], env=env)

    def effective_config(self) -> dict[str, str]:
        result = run(["ssh", "-G", "-F", str(self.ssh_dir / "config"), HOST])
        self.assertEqual(result.returncode, 0, result.stderr)
        return dict(line.split(" ", 1) for line in result.stdout.splitlines() if " " in line)

    def test_pi_host_checks_the_pinned_key_strictly(self) -> None:
        self.assertEqual(self.write_config().returncode, 0)
        config = self.effective_config()
        self.assertEqual(config["stricthostkeychecking"], "true")
        self.assertEqual(config["hostkeyalias"], "raspberry-pi")
        self.assertEqual(config["userknownhostsfile"], str(KNOWN_HOSTS))

    def test_pi_host_keeps_user_key_tunnel_and_keepalive(self) -> None:
        self.assertEqual(self.write_config().returncode, 0)
        config = self.effective_config()
        self.assertEqual(config["user"], USER)
        self.assertEqual(config["identityfile"], str(self.ssh_dir / "id_ed25519"))
        self.assertEqual(config["proxycommand"], "cloudflared access ssh --hostname %h")
        self.assertEqual(config["serveraliveinterval"], "30")
        self.assertEqual(config["serveralivecountmax"], "5")

    def test_writes_private_key_and_config_readable_only_by_owner(self) -> None:
        self.assertEqual(self.write_config().returncode, 0)
        key = self.ssh_dir / "id_ed25519"
        self.assertEqual(key.read_text(), KEY + "\n")
        for path in (key, self.ssh_dir / "config"):
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600, path)

    def test_fails_when_an_input_is_missing(self) -> None:
        for name in ("PI_HOST", "PI_USER", "PI_SSH_KEY"):
            with self.subTest(missing=name):
                result = self.write_config(**{name: ""})
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(name, result.stderr)

    def test_known_hosts_pins_the_pi_host_key_under_its_alias(self) -> None:
        self.assertEqual(KNOWN_HOSTS.read_text(), PINNED_LINE + "\n")
        result = run(["ssh-keygen", "-lf", str(KNOWN_HOSTS)])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(PINNED_FINGERPRINT, result.stdout)
        self.assertIn("raspberry-pi", result.stdout)


if __name__ == "__main__":
    unittest.main()
