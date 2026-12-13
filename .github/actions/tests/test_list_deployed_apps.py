"""Tests for the list-deployed-apps local action's script
(.github/actions/list-deployed-apps/list_deployed_apps.py).

Each test points the script at a deploy script and a cockpit-app directory, either throwaway
fixtures or the repo's own, and reads back the matrix it prints and its exit code. No network.

Run: make actions-test
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ACTION = Path(__file__).resolve().parents[1] / "list-deployed-apps"
SCRIPT = ACTION / "list_deployed_apps.py"
REPO = Path(__file__).resolve().parents[3]


def deploy_script(*apps: str) -> str:
    """A deploy script whose port map holds these apps, shaped like deploy-apps.sh."""
    entries = "\n".join(f'  [{app}]="{4200 + i}"' for i, app in enumerate(apps))
    return f'#!/bin/bash\nset -e\n\ndeclare -A apps=(\n{entries}\n)\n\nfor app in "${{!apps[@]}}"; do\n  echo "$app"\ndone\n'


def run(deploy: Path, app_dir: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(SCRIPT), str(deploy), str(app_dir)], capture_output=True, text=True
    )


class ListDeployedAppsTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.deploy = self.root / "deploy-apps.sh"
        self.app_dir = self.root / "cockpit-app"

    def given_app(self, name: str) -> None:
        dockerfile = self.app_dir / "apps" / name / "Dockerfile"
        dockerfile.parent.mkdir(parents=True)
        dockerfile.write_text("FROM nginx\n")

    def matrix(self) -> list[dict[str, str]]:
        result = run(self.deploy, self.app_dir)
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)["include"]

    def test_every_app_in_the_port_map_gets_its_own_image(self) -> None:
        self.given_app("login")
        self.given_app("habits")
        self.deploy.write_text(deploy_script("login", "habits"))

        self.assertEqual(
            self.matrix(),
            [
                {
                    "image": "habits",
                    "project": "habits",
                    "targets": "lint,build,test",
                    "dockerfile": "apps/habits/Dockerfile",
                },
                {
                    "image": "login",
                    "project": "login",
                    "targets": "lint,build,test",
                    "dockerfile": "apps/login/Dockerfile",
                },
            ],
        )

    def test_storybook_is_built_from_the_shared_ui_library(self) -> None:
        self.deploy.write_text(deploy_script("storybook"))

        self.assertEqual(
            self.matrix(),
            [
                {
                    "image": "storybook",
                    "project": "react-ui",
                    "targets": "build-storybook",
                    "dockerfile": "libs/shared/ui/react/Dockerfile.storybook",
                }
            ],
        )

    def test_an_app_with_no_dockerfile_fails_the_listing(self) -> None:
        self.deploy.write_text(deploy_script("ghost"))

        result = run(self.deploy, self.app_dir)

        self.assertEqual(result.returncode, 2)
        self.assertIn("ghost", result.stderr)
        self.assertEqual(result.stdout, "")

    def test_a_deploy_script_without_a_port_map_fails_the_listing(self) -> None:
        self.deploy.write_text("#!/bin/bash\necho nothing to deploy\n")

        result = run(self.deploy, self.app_dir)

        self.assertEqual(result.returncode, 2)
        self.assertIn("port map", result.stderr)

    def test_every_image_in_the_repo_port_map_has_a_dockerfile(self) -> None:
        app_dir = REPO / "cockpit-app"
        result = run(REPO / "deployment-scripts" / "deploy-apps.sh", app_dir)

        self.assertEqual(result.returncode, 0, result.stderr)
        matrix = json.loads(result.stdout)["include"]
        self.assertTrue(matrix)
        for entry in matrix:
            self.assertTrue((app_dir / entry["dockerfile"]).is_file(), entry)

if __name__ == "__main__":
    unittest.main()
