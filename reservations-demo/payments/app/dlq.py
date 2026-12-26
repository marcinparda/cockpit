"""The dead-letter queues of this service: `python -m app.dlq list` shows the messages that kept failing,
`python -m app.dlq requeue` sends them back for processing (with a fresh retry count).

Reservations has the same file on purpose: the services share no code.
"""

import asyncio
import json
import sys

import aio_pika
from aio_pika.abc import AbstractIncomingMessage

from app import config, consumers, messaging


def _describe(queue_name: str, message: AbstractIncomingMessage) -> str:
    try:
        envelope = messaging.decode(message.body)
        what = f"{envelope.type} request_id={envelope.request_id}"
    except messaging.UnknownContract:
        what = "not a message envelope"
    headers = message.headers or {}
    attempts, error = headers.get(messaging.RETRIES_HEADER), headers.get(messaging.ERROR_HEADER)
    return f"{queue_name} message_id={message.message_id} {what} attempts={attempts!s} error={error!s}"


async def _take(channel: aio_pika.abc.AbstractChannel, queue_name: str) -> list[AbstractIncomingMessage]:
    await messaging.declare_queues(channel, queue_name)
    dead_queue = await channel.declare_queue(messaging.dead_letter_queue_name(queue_name), durable=True)
    taken: list[AbstractIncomingMessage] = []
    while (message := await dead_queue.get(no_ack=False, fail=False)) is not None:
        taken.append(message)
    return taken


async def run(command: str) -> int:
    connection = await aio_pika.connect_robust(config.BROKER_URL)
    total = 0
    async with connection:
        for queue_name in consumers.QUEUES:
            channel = await connection.channel()
            for message in await _take(channel, queue_name):
                total += 1
                print(_describe(queue_name, message))
                if command == "requeue":
                    # Straight back to the work queue; the retry count and error of the failed tries are dropped.
                    await channel.default_exchange.publish(
                        aio_pika.Message(
                            message.body,
                            message_id=message.message_id,
                            content_type=message.content_type,
                            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                        ),
                        routing_key=queue_name,
                    )
                    await message.ack()
            # Left unacknowledged by `list`, the messages return to the dead-letter queue when the channel closes.
            await channel.close()
    if command == "requeue":
        print(json.dumps({"requeued": total}))
    elif total == 0:
        print("No dead-lettered messages")
    return 0


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in ("list", "requeue"):
        print("usage: python -m app.dlq list|requeue", file=sys.stderr)
        return 2
    return asyncio.run(run(sys.argv[1]))


if __name__ == "__main__":
    sys.exit(main())
