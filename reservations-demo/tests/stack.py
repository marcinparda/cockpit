"""Reaching into the running stack from a test: its containers, its databases and its broker."""

import json
import subprocess
import time
from collections.abc import Callable
from pathlib import Path

COMPOSE_DIR = Path(__file__).resolve().parents[1]


def compose(*args: str, stdin: str | None = None) -> str:
    return subprocess.run(
        ["docker", "compose", *args], cwd=COMPOSE_DIR, input=stdin, capture_output=True, text=True, check=True
    ).stdout


def sql(service: str, statement: str) -> str:
    """Run SQL in a service's own database (each service's database is named after the service)."""
    name = service.removesuffix("-db")
    return compose("exec", "-T", service, "psql", "-U", name, "-d", name, "-t", "-A", "-c", statement).strip()


def wait_until(condition: Callable[[], bool], what: str, seconds: float = 20) -> None:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if condition():
            return
        time.sleep(0.2)
    raise AssertionError(f"Timed out waiting for {what}")


_REPUBLISH = """
import asyncio, os, sys
import aio_pika

async def main(message_id, routing_key, body):
    connection = await aio_pika.connect_robust(os.environ["BROKER_URL"])
    channel = await connection.channel(publisher_confirms=True)
    exchange = await channel.declare_exchange("reservations-demo.events", aio_pika.ExchangeType.TOPIC, durable=True)
    await exchange.publish(aio_pika.Message(body.encode(), message_id=message_id), routing_key=routing_key)
    await connection.close()

asyncio.run(main(*sys.argv[1:]))
"""


def deliver_again(message_id: str, routing_key: str, body: str) -> None:
    """Put a message with the same id on the broker again, as an at-least-once broker may."""
    compose("exec", "-T", "payments", "python", "-c", _REPUBLISH, message_id, routing_key, body)


def queues_are_drained() -> bool:
    rows = compose(
        "exec",
        "-T",
        "rabbitmq",
        "rabbitmqctl",
        "list_queues",
        "-q",
        "--no-table-headers",
        "messages",
        "messages_unacknowledged",
    )
    return all(count == "0" for row in rows.splitlines() for count in row.split())


def outbox_message(service: str, event_type: str, reservation_id: str) -> tuple[str, str]:
    """The id and the envelope (as published) of a service's stored event about a reservation."""
    row = sql(
        service,
        "SELECT json_build_object('message_id', id, 'type', type, 'version', version, "
        "'occurred_at', created_at, 'data', payload, 'request_id', request_id) FROM outbox "
        f"WHERE type = '{event_type}' AND payload->>'reservation_id' = '{reservation_id}'",
    )
    envelope = json.loads(row)
    return envelope["message_id"], row
