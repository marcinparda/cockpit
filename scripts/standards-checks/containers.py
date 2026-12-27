#!/usr/bin/env python3
"""Container rules of docs/standards/global/containers.md."""

import re

from standards_lib import ROOT, finish, rel, tracked

failures: list[str] = []

# Pinned minor tag: `python:3.12-slim`, `nginx:1.30-alpine`; never `:latest` or a bare major.
PINNED = re.compile(r"^[\w./-]+:v?\d+\.\d+(\.\d+)?(-[\w.]+)?$")
# Dev-only pgadmin is exempt; `deploy-extras.sh` services are not scanned.
UNPINNED_EXEMPT = ("dpage/pgadmin4",)


def check_pinned(image: str, where: str) -> None:
    if image.startswith(UNPINNED_EXEMPT):
        return
    if not PINNED.match(image):
        failures.append(f"{where}: image `{image}` is not a pinned minor tag")
    if "redis-stack" in image or (image.startswith("redis:") and not image.endswith("-alpine")):
        failures.append(f"{where}: Redis must be the plain official `redis:<minor>-alpine`, not `{image}`")


# Multi-stage API Dockerfile with a production and a dev target, built from the committed lock.
api_dockerfile = ROOT / "cockpit-api/Dockerfile"
text = api_dockerfile.read_text()
stages = re.findall(r"^FROM\s+\S+(?:\s+AS\s+(\S+))?", text, re.MULTILINE | re.IGNORECASE)
if len(stages) < 2:
    failures.append("cockpit-api/Dockerfile: must be a multi-stage build")
for target in ("production", "dev"):
    if target not in stages:
        failures.append(f"cockpit-api/Dockerfile: missing the `{target}` target")
if "poetry.lock" not in text or "--only main" not in text or re.search(r"poetry\s+lock", text):
    failures.append("cockpit-api/Dockerfile: install from the committed poetry.lock (`--only main` for production), never `poetry lock`")

# `.dockerignore`: API excludes non-runtime files; the app context is an allowlist.
for context in ("cockpit-api", "cockpit-app"):
    ignore = ROOT / context / ".dockerignore"
    if not ignore.is_file():
        failures.append(f"{context}/.dockerignore is missing")
app_ignore = ROOT / "cockpit-app/.dockerignore"
if app_ignore.is_file() and "*" not in [line.strip() for line in app_ignore.read_text().splitlines()]:
    failures.append("cockpit-app/.dockerignore must be an allowlist (start with `*`)")

# Base images: Dockerfile FROM lines (ARG defaults resolved), compose files and the API deploy script.
dockerfiles = [p for p in tracked("cockpit-api", "cockpit-app") if p.name == "Dockerfile" or p.name.startswith("Dockerfile.")]
for dockerfile in dockerfiles:
    content = dockerfile.read_text()
    args = dict(re.findall(r"^ARG\s+(\w+)=(\S+)", content, re.MULTILINE))
    for source in re.findall(r"^FROM\s+(\S+)", content, re.MULTILINE):
        image = re.sub(r"\$\{(\w+)\}", lambda m: args.get(m.group(1), m.group(0)), source)
        if image in stages:  # a later stage built from an earlier one
            continue
        check_pinned(image, rel(dockerfile))
        if dockerfile != api_dockerfile and not re.match(r"^nginx:[\d.]+-alpine$", image):
            failures.append(f"{rel(dockerfile)}: frontend images serve from pinned nginx Alpine, not `{image}`")
for compose in tracked("cockpit-api/docker-compose*.yml"):
    for image in re.findall(r"^\s*image:\s*(\S+)", compose.read_text(), re.MULTILINE):
        check_pinned(image, rel(compose))
deploy_api = ROOT / "deployment-scripts/deploy-api.sh"
for image in re.findall(r'^\w*_IMAGE="([^"]+)"', deploy_api.read_text(), re.MULTILINE):
    check_pinned(image, rel(deploy_api))

# Observability stack: pinned images in the compose file and the deploy script.
observability_compose = ROOT / "observability/docker-compose.yml"
compose_images = re.findall(r"^\s*image:\s*(\S+)", observability_compose.read_text(), re.MULTILINE)
deploy_observability = ROOT / "deployment-scripts/deploy-observability.sh"
script_images = re.findall(r'^\w*_IMAGE="([^"]+)"', deploy_observability.read_text(), re.MULTILINE)
for image in compose_images:
    check_pinned(image, rel(observability_compose))
for image in script_images:
    check_pinned(image, rel(deploy_observability))
if sorted(compose_images) != sorted(script_images):
    failures.append(f"{rel(observability_compose)} and {rel(deploy_observability)} pin different images: {sorted(compose_images)} vs {sorted(script_images)}")

# `linux/arm64`: every image build in a workflow targets it.
for workflow in tracked(".github/workflows/*.yml"):
    lines = workflow.read_text().splitlines()
    for number, line in enumerate(lines):
        if "uses: docker/build-push-action" not in line:
            continue
        step_end = next((i for i in range(number + 1, len(lines)) if re.match(r"^\s*- (name|uses|run|id):", lines[i])), len(lines))
        platforms = [m.group(1) for l in lines[number:step_end] if (m := re.match(r"^\s*platforms:\s*(\S+)", l))]
        if platforms != ["linux/arm64"]:
            failures.append(f"{rel(workflow)}:{number + 1}: docker/build-push-action must set `platforms: linux/arm64`")

# Every production `docker run -d` in the deploy scripts passes `--memory`.
for script in tracked("deployment-scripts/deploy-*.sh"):
    joined = re.sub(r"\\\n", " ", script.read_text())
    for number, line in enumerate(joined.splitlines(), 1):
        if re.search(r"\bdocker run\b.*\s-d\b", line) and "--memory" not in line:
            failures.append(f"{rel(script)}: `docker run -d` without `--memory` (logical line {number})")

# SPA nginx config falls back to index.html; the prerendered parda-me is checked by its ADR script.
for conf in tracked("cockpit-app/**/nginx/*.conf"):
    if "parda-me" in conf.name:
        continue
    if "try_files $uri $uri/ /index.html" not in conf.read_text():
        failures.append(f"{rel(conf)}: missing `try_files $uri $uri/ /index.html`")

finish("containers", failures)
