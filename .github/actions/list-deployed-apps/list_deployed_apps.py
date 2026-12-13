"""Print the GitHub Actions matrix of images Deploy All Apps builds: one entry per App in the
deploy script's port map (`declare -A apps=(...)` in deployment-scripts/deploy-apps.sh).

Each entry names the Nx project to check and build, its targets, and the Dockerfile (relative to
cockpit-app/) the image is built from. An App's Dockerfile is `apps/<app>/Dockerfile`; images
that are not an Nx App (Storybook) are listed in NON_APP_IMAGES.

Usage: list_deployed_apps.py <deploy-script> <cockpit-app-dir>
Prints `{"include": [...]}` sorted by App name. Exit 2 when the deploy script has no port map
or names an image this script can't build.
"""

import json
import re
import sys
from pathlib import Path

APP_TARGETS = "lint,build,test"

NON_APP_IMAGES = {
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


def deployed_apps(deploy_script: str) -> list[str]:
    port_map = PORT_MAP.search(deploy_script)
    if not port_map:
        raise ListingError("no `declare -A apps=(...)` port map in the deploy script")
    return sorted(ENTRY.findall(port_map.group(1)))


def image(app: str, app_dir: Path) -> dict[str, str]:
    if app in NON_APP_IMAGES:
        return {"app": app, **NON_APP_IMAGES[app]}
    dockerfile = f"apps/{app}/Dockerfile"
    if not (app_dir / dockerfile).is_file():
        raise ListingError(f"{app} is in the port map but cockpit-app/{dockerfile} does not exist")
    return {"app": app, "project": app, "targets": APP_TARGETS, "dockerfile": dockerfile}


def main() -> int:
    deploy_script, app_dir = Path(sys.argv[1]), Path(sys.argv[2])
    try:
        matrix = [image(app, app_dir) for app in deployed_apps(deploy_script.read_text())]
    except ListingError as error:
        print(f"list_deployed_apps: {error}", file=sys.stderr)
        return 2
    print(json.dumps({"include": matrix}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
