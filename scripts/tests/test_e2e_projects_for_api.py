"""Tests for scripts/e2e-projects-for-api.sh: which journey-test projects an API change needs.

Each test runs the script in a throwaway git repo. The Apps declare the API code they call in
`metadata.apiPaths`; the e2e projects declare none and test the Apps in their
`implicitDependencies`: `store-e2e` tests Store and Login, `cockpit-e2e` tests Cockpit and
Habits. No e2e project tests Notes.

Run: make gate-test
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "e2e-projects-for-api.sh"


def app(name: str, api_paths: list[str]) -> str:
    return json.dumps({"name": name, "metadata": {"apiPaths": api_paths}})


def e2e(name: str, apps: list[str]) -> str:
    return json.dumps({"name": name, "implicitDependencies": apps})


FILES = {
    "cockpit-api/src/main.py": "app = 1\n",
    "cockpit-api/src/services/redis_store/router.py": "store = 1\n",
    "cockpit-api/src/services/dashboard/router.py": "dashboard = 1\n",
    "cockpit-api/src/services/habits/router.py": "habits = 1\n",
    "cockpit-api/src/services/brain/router.py": "brain = 1\n",
    "cockpit-api/src/services/vikunja/router.py": "vikunja = 1\n",
    "cockpit-api/src/services/authentication/router.py": "auth = 1\n",
    "cockpit-api/scripts/seed_redis_store.py": "seed = 1\n",
    "cockpit-app/apps/store/src/main.tsx": "store\n",
    "cockpit-app/apps/store/project.json": app(
        "store",
        ["cockpit-api/src/services/redis_store", "cockpit-api/scripts/seed_redis_store.py"],
    ),
    "cockpit-app/apps/login/project.json": app("login", []),
    "cockpit-app/apps/cockpit/project.json": app(
        "cockpit", ["cockpit-api/src/services/dashboard"]
    ),
    "cockpit-app/apps/habits/project.json": app("habits", ["cockpit-api/src/services/habits"]),
    "cockpit-app/apps/notes/project.json": app("notes", ["cockpit-api/src/services/brain"]),
    "cockpit-app/apps/store-e2e/project.json": e2e("store-e2e", ["store", "login"]),
    "cockpit-app/apps/cockpit-e2e/project.json": e2e("cockpit-e2e", ["cockpit", "habits"]),
}


# A git hook (pre-push runs `make check`) exports GIT_DIR and friends. Inherited, they point
# `git init` and `git config` at the real repo: it turns bare and gets the test identity.
ISOLATED_ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}


def git(repo: Path, *args: str) -> None:
    subprocess.run(["git", *args], cwd=repo, env=ISOLATED_ENV, check=True, capture_output=True)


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
            ["bash", str(SCRIPT), "HEAD"],
            cwd=self.repo,
            env=ISOLATED_ENV,
            capture_output=True,
            text=True,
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
        self.assertEqual(self.needed(), ["cockpit-e2e", "store-e2e"])

    def test_a_path_of_any_app_a_project_tests_needs_that_project(self) -> None:
        self.write("cockpit-api/src/services/dashboard/router.py", "dashboard = 2\n")
        self.assertEqual(self.needed(), ["cockpit-e2e"])
        self.write("cockpit-api/src/services/dashboard/router.py", "dashboard = 1\n")
        self.write("cockpit-api/src/services/habits/router.py", "habits = 2\n")
        self.assertEqual(self.needed(), ["cockpit-e2e"])

    def test_a_path_of_an_app_no_project_tests_needs_nothing(self) -> None:
        self.write("cockpit-api/src/services/brain/router.py", "brain = 2\n")
        self.assertEqual(self.needed(), [])

    def test_a_frontend_change_needs_nothing(self) -> None:
        self.write("cockpit-app/apps/store/src/main.tsx", "changed\n")
        self.assertEqual(self.needed(), [])


if __name__ == "__main__":
    unittest.main()
