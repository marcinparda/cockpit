"""Guards on the App→API map that scripts/e2e-projects-for-api.sh reads.

Every App under cockpit-app/apps/ declares the API code it calls in its project.json
`metadata.apiPaths` (an empty list when it calls nothing beyond the script's SHARED list), and
every declared path exists, so renaming or deleting an API service forces the map to follow.
The e2e projects declare none: they take the paths of the Apps in their `implicitDependencies`.

Run: make gate-test
"""

import json
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
APPS = REPO / "cockpit-app" / "apps"


def project_jsons(e2e: bool) -> list[Path]:
    return sorted(p for p in APPS.glob("*/project.json") if p.parent.name.endswith("-e2e") == e2e)


class AppApiPathsTest(unittest.TestCase):
    def test_there_are_apps_to_check(self) -> None:
        self.assertTrue(project_jsons(e2e=False))

    def test_every_app_declares_its_api_paths(self) -> None:
        for project_json in project_jsons(e2e=False):
            with self.subTest(app=project_json.parent.name):
                metadata = json.loads(project_json.read_text()).get("metadata", {})
                self.assertIn("apiPaths", metadata, f"{project_json} has no metadata.apiPaths")
                self.assertIsInstance(metadata["apiPaths"], list)

    def test_every_declared_path_exists(self) -> None:
        for project_json in project_jsons(e2e=False):
            api_paths = json.loads(project_json.read_text()).get("metadata", {}).get("apiPaths", [])
            for path in api_paths:
                with self.subTest(app=project_json.parent.name, path=path):
                    self.assertTrue((REPO / path).exists(), f"{project_json}: {path} does not exist")

    def test_no_e2e_project_declares_api_paths(self) -> None:
        for project_json in project_jsons(e2e=True):
            with self.subTest(project=project_json.parent.name):
                metadata = json.loads(project_json.read_text()).get("metadata", {})
                self.assertNotIn(
                    "apiPaths",
                    metadata,
                    f"{project_json}: declare apiPaths on the Apps in implicitDependencies",
                )


if __name__ == "__main__":
    unittest.main()
