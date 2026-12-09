"""Tests for scripts/e2e-projects-for-api.sh: which journey-test projects an API change needs.

Each test runs the script in a throwaway git repo with two e2e projects: `store-e2e` declares
an API service path in `metadata.apiPaths`, `habits-e2e` declares none.

Run: make gate-test
"""

import json
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "e2e-projects-for-api.sh"

FILES = {
    "cockpit-api/src/main.py": "app = 1\n",
    "cockpit-api/src/services/redis_store/router.py": "store = 1\n",
    "cockpit-api/src/services/vikunja/router.py": "vikunja = 1\n",
    "cockpit-api/src/services/authentication/router.py": "auth = 1\n",
    "cockpit-api/scripts/seed_redis_store.py": "seed = 1\n",
    "cockpit-app/apps/store/src/main.tsx": "store\n",
    "cockpit-app/apps/store-e2e/project.json": json.dumps(
        {
            "name": "store-e2e",
            "metadata": {
                "apiPaths": [
                    "cockpit-api/src/services/redis_store",
                    "cockpit-api/scripts/seed_redis_store.py",
                ]
            },
        }
    ),
    "cockpit-app/apps/habits-e2e/project.json": json.dumps({"name": "habits-e2e"}),
}


def git(repo: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)


class E2eProjectsForApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self._tmp.name)
        git(self.repo, "init", "-q")
        git(self.repo, "config", "user.email", "test@example.com")
        git(self.repo, "config", "user.name", "test")
        for path, content in FILES.items():
            self.write(path, content)
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-qm", "base")

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def write(self, path: str, content: str) -> None:
        file = self.repo / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content)

    def needed(self) -> list[str]:
        result = subprocess.run(
            ["bash", str(SCRIPT), "HEAD"], cwd=self.repo, capture_output=True, text=True
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return sorted(result.stdout.split())

    def test_no_change_needs_nothing(self) -> None:
        self.assertEqual(self.needed(), [])

    def test_a_declared_service_path_needs_only_its_project(self) -> None:
        self.write("cockpit-api/src/services/redis_store/router.py", "store = 2\n")
        self.assertEqual(self.needed(), ["store-e2e"])

    def test_a_declared_file_needs_its_project(self) -> None:
        self.write("cockpit-api/scripts/seed_redis_store.py", "seed = 2\n")
        self.assertEqual(self.needed(), ["store-e2e"])

    def test_an_undeclared_service_needs_nothing(self) -> None:
        self.write("cockpit-api/src/services/vikunja/router.py", "vikunja = 2\n")
        self.assertEqual(self.needed(), [])

    def test_a_shared_path_needs_every_project(self) -> None:
        self.write("cockpit-api/src/services/authentication/router.py", "auth = 2\n")
        self.assertEqual(self.needed(), ["habits-e2e", "store-e2e"])

    def test_a_frontend_change_needs_nothing(self) -> None:
        self.write("cockpit-app/apps/store/src/main.tsx", "changed\n")
        self.assertEqual(self.needed(), [])


if __name__ == "__main__":
    unittest.main()
