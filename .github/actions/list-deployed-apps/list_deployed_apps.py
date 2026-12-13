"""Print the GitHub Actions matrix of images Deploy All Apps builds: one entry per image in the
deploy script's port map (`declare -A apps=(...)` in deployment-scripts/deploy-apps.sh).

Each entry names the Nx project to check and build, its targets, and the Dockerfile (relative to
cockpit-app/) the image is built from. An App's Dockerfile is `apps/<app>/Dockerfile`; images
that are not an Nx App (Storybook) are listed in NON_APP_IMAGES.

Usage: list_deployed_apps.py <deploy-script> <cockpit-app-dir>
Prints `{"include": [...]}` sorted by image name. Exit 2 when the deploy script has no port map
or names an image this script can't build.
"""

import json
import re
import sys
from pathlib import Path
from typing import TypedDict

APP_TARGETS = "lint,build,test"


class Build(TypedDict):
    project: str
    targets: str
    dockerfile: str


class MatrixEntry(Build):
    image: str


NON_APP_IMAGES: dict[str, Build] = {
    "storybook": {
        "project": "react-ui",
        "targets": "build-storybook",
        "dockerfile": "libs/shared/ui/react/Dockerfile.storybook",
    },
}

PORT_MAP = re.compile(r"^declare -A apps=\((.*?)^\)", re.MULTILINE | re.DOTALL)
ENTRY = re.compile(r"^\s*\[([\w-]+)\]=", re.MULTILINE)


class ListingError(ValueError):
    """The deploy script can't be turned into a matrix."""


def port_map_images(script_text: str) -> list[str]:
    """Image names in the deploy script's port map, sorted; ListingError when it has none."""
    port_map = PORT_MAP.search(script_text)
    if not port_map:
        raise ListingError("no `declare -A apps=(...)` port map in the deploy script")
    return sorted(ENTRY.findall(port_map.group(1)))


def matrix_entry(image: str, app_dir: Path) -> MatrixEntry:
    """How to check, build and push one image; ListingError when its Dockerfile is missing."""
    if image in NON_APP_IMAGES:
        return {"image": image, **NON_APP_IMAGES[image]}
    dockerfile = f"apps/{image}/Dockerfile"
    if not (app_dir / dockerfile).is_file():
        raise ListingError(f"{image} is in the port map but cockpit-app/{dockerfile} does not exist")
    return {"image": image, "project": image, "targets": APP_TARGETS, "dockerfile": dockerfile}


def main() -> int:
    deploy_script, app_dir = Path(sys.argv[1]), Path(sys.argv[2])
    try:
        images = port_map_images(deploy_script.read_text())
        matrix = [matrix_entry(image, app_dir) for image in images]
    except ListingError as error:
        print(f"list_deployed_apps: {error}", file=sys.stderr)
        return 2
    print(json.dumps({"include": matrix}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
