"""The dead-letter queues of this service: `python -m app.dlq list` shows the messages that landed there (kept
failing, or no contract describes them), `python -m app.dlq requeue [message id]` sends one or all back for processing
(with a fresh retry count).

Reservations has the same file on purpose: the services share no code.

The queue is never drained into memory: the command looks at one message at a time, and a message it does not send
back goes to the end of the queue again before the next is read, so every message stays available to others while
the command runs. Only as many messages as the queue held at the start are looked at, so the command ends.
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


async def _visit(
    channel: aio_pika.abc.AbstractChannel, queue_name: str, command: str, wanted: str | None
) -> tuple[int, int, bool]:
    """Look at each message the dead-letter queue holds now. Returns how many were looked at, how many were sent back
    and whether `wanted` was among them."""
    await messaging.declare_queues(channel, queue_name)
    dead_name = messaging.dead_letter_queue_name(queue_name)
    dead_queue = await channel.declare_queue(dead_name, durable=True)
    looked_at, sent_back, found = 0, 0, False
    for _ in range(dead_queue.declaration_result.message_count or 0):
        message = await dead_queue.get(no_ack=False, fail=False)
        if message is None:
            break
        looked_at += 1
        is_wanted = wanted is not None and message.message_id == wanted
        found = found or is_wanted
        if command == "requeue" and (wanted is None or is_wanted):
            print(_describe(queue_name, message))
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
            sent_back += 1
        else:
            if command == "list":
                print(_describe(queue_name, message))
            # Published (and confirmed) before the original is acknowledged, so a crash in between leaves a
            # duplicate, never a lost message.
            await channel.default_exchange.publish(
                aio_pika.Message(
                    message.body,
                    message_id=message.message_id,
                    content_type=message.content_type,
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                    headers=message.headers,
                ),
                routing_key=dead_name,
            )
        await message.ack()
    return looked_at, sent_back, found


async def run(command: str, wanted: str | None = None) -> int:
    connection = await aio_pika.connect_robust(config.BROKER_URL)
    looked_at, total, found = 0, 0, False
    async with connection:
        for queue_name in consumers.QUEUES:
            channel = await connection.channel()
            seen, sent_back, was_found = await _visit(channel, queue_name, command, wanted)
            looked_at += seen
            total += sent_back
            found = found or was_found
            await channel.close()
    if wanted is not None and not found:
        print(f"No dead-lettered message with id {wanted}; nothing was sent back", file=sys.stderr)
        return 1
    if command == "requeue":
        print(json.dumps({"requeued": total}))
    elif looked_at == 0:
        print("No dead-lettered messages")
    return 0


def main() -> int:
    args = sys.argv[1:]
    if not (args and args[0] == "list" and len(args) == 1) and not (args and args[0] == "requeue" and len(args) <= 2):
        print("usage: python -m app.dlq list | python -m app.dlq requeue [message id]", file=sys.stderr)
        return 2
    return asyncio.run(run(args[0], args[1] if len(args) == 2 else None))


if __name__ == "__main__":
    sys.exit(main())
