"""What the stack exposes to the host: only the gateway and the frontend."""

import json
import subprocess
from pathlib import Path

COMPOSE_DIR = Path(__file__).resolve().parents[1]


def test_only_the_gateway_and_the_frontend_publish_ports() -> None:
    config = json.loads(
        subprocess.run(
            ["docker", "compose", "config", "--format", "json"],
            cwd=COMPOSE_DIR,
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    )
    published = {name for name, service in config["services"].items() if service.get("ports")}
    assert published == {"gateway", "frontend"}


def test_every_service_has_a_health_check() -> None:
    config = json.loads(
        subprocess.run(
            ["docker", "compose", "config", "--format", "json"],
            cwd=COMPOSE_DIR,
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    )
    assert all("healthcheck" in service for service in config["services"].values())


def test_each_service_has_its_own_database_and_none_reads_another() -> None:
    config = json.loads(
        subprocess.run(
            ["docker", "compose", "config", "--format", "json"],
            cwd=COMPOSE_DIR,
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    )
    hosts = {
        name: config["services"][name]["environment"]["DATABASE_URL"].split("@")[1].split(":")[0]
        for name in ("gateway", "reservations", "payments")
    }
    assert hosts == {"gateway": "gateway-db", "reservations": "reservations-db", "payments": "payments-db"}


def test_two_instances_of_reservations_run() -> None:
    running = subprocess.run(
        ["docker", "compose", "ps", "--status", "running", "--format", "{{.Service}}", "reservations"],
        cwd=COMPOSE_DIR,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.split()
    assert len(running) >= 2
