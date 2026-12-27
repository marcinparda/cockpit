"""The observability deploy script refuses to run without its Grafana admin password."""

import os
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "deployment-scripts" / "deploy-observability.sh"


class DeployObservabilityTest(unittest.TestCase):
    def run_script(self, **env: str) -> subprocess.CompletedProcess[str]:
        # The password check comes before any docker call, so it fails the same without Docker.
        base = {"PATH": os.environ["PATH"], "HOME": os.environ.get("HOME", "/tmp")}
        return subprocess.run(["bash", str(SCRIPT)], env={**base, **env}, capture_output=True, text=True, check=False)

    def test_missing_password_fails_the_deploy(self) -> None:
        result = self.run_script()
        self.assertEqual(result.returncode, 1)
        self.assertIn("GRAFANA_ADMIN_PASSWORD is not set", result.stderr)

    def test_empty_password_fails_the_deploy(self) -> None:
        result = self.run_script(GRAFANA_ADMIN_PASSWORD="")
        self.assertEqual(result.returncode, 1)
        self.assertIn("GRAFANA_ADMIN_PASSWORD is not set", result.stderr)

    def test_whitespace_only_password_fails_the_deploy(self) -> None:
        result = self.run_script(GRAFANA_ADMIN_PASSWORD=" \t ")
        self.assertEqual(result.returncode, 1)
        self.assertIn("GRAFANA_ADMIN_PASSWORD is not set", result.stderr)


if __name__ == "__main__":
    unittest.main()
