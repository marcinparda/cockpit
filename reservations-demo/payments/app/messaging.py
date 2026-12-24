"""The broker side: the outbox relay (publishes stored events) and the consumer (reads messages).

Reservations has the same file on purpose: the services share no code, only the contracts in `contracts/`.
"""

import asyncio
import json
import logging
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

import aio_pika
from aio_pika.abc import AbstractIncomingMessage, AbstractRobustConnection
from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.db import OutboxEvent, ProcessedMessage

logger = logging.getLogger(__name__)

EXCHANGE = "reservations-demo.events"
RELAY_BATCH = 50
RELAY_IDLE_SECONDS = 0.3
PUBLISH_TIMEOUT_SECONDS = 10


class Envelope(BaseModel):
    """The shape of every message: what happened (`type`, `version`, `data`) plus who and when."""

    message_id: uuid.UUID
    type: str
    version: int
    occurred_at: datetime
    data: dict[str, object]


class UnknownContract(Exception):
    """A message whose type, version or data no contract of this service describes."""


def envelope(row: OutboxEvent) -> dict[str, object]:
    return {
        "message_id": str(row.id),
        "type": row.type,
        "version": row.version,
        "occurred_at": row.created_at.isoformat(),
        "data": row.payload,
    }


def decode(body: bytes) -> Envelope:
    try:
        return Envelope.model_validate_json(body)
    except ValidationError as error:
        raise UnknownContract("Not a message envelope") from error


async def connect(url: str) -> AbstractRobustConnection:
    """Wait for the broker. The connection reconnects by itself when the broker goes away later."""
    while True:
        try:
            return await aio_pika.connect_robust(url)
        except (OSError, aio_pika.exceptions.AMQPError):
            logger.warning("Broker not reachable yet, retrying")
            await asyncio.sleep(1)


async def _publish_batch(
    session_maker: async_sessionmaker[AsyncSession], exchange: aio_pika.abc.AbstractExchange
) -> int:
    """Publish the oldest unpublished events and mark them. `skip_locked` lets several instances share the work."""
    async with session_maker() as session:
        rows = (
            await session.scalars(
                select(OutboxEvent)
                .where(OutboxEvent.published_at.is_(None))
                .order_by(OutboxEvent.created_at)
                .limit(RELAY_BATCH)
                .with_for_update(skip_locked=True)
            )
        ).all()
        for row in rows:
            message = aio_pika.Message(
                json.dumps(envelope(row)).encode(),
                message_id=str(row.id),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            )
            # mandatory: a message no queue accepted is returned and raises, so its row stays unpublished.
            await exchange.publish(message, routing_key=row.type, mandatory=True, timeout=PUBLISH_TIMEOUT_SECONDS)
            row.published_at = datetime.now(UTC)
        await session.commit()
        return len(rows)


async def relay_outbox(connection: AbstractRobustConnection, session_maker: async_sessionmaker[AsyncSession]) -> None:
    """Publish stored events for ever. An event stored while the broker is down goes out once it is back: the row
    stays unpublished until the broker confirmed it. Delivery is at least once, so consumers must ignore repeats."""
    while True:
        try:
            channel = await connection.channel(publisher_confirms=True)
            exchange = await channel.declare_exchange(EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
            while True:
                if not await _publish_batch(session_maker, exchange):
                    await asyncio.sleep(RELAY_IDLE_SECONDS)
        except Exception:
            logger.exception("Publishing outbox events failed, retrying")
            await asyncio.sleep(RELAY_IDLE_SECONDS)


async def start_consumer(
    connection: AbstractRobustConnection,
    queue_name: str,
    routing_key: str,
    handle: Callable[[Envelope], Awaitable[None]],
) -> None:
    """Declare the durable queue, bind it to `routing_key` and call `handle` for each message. A message no contract
    describes is dropped (a dead-letter queue is out of scope); any other failure puts it back to be retried."""
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=10)
    exchange = await channel.declare_exchange(EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
    queue = await channel.declare_queue(queue_name, durable=True)
    await queue.bind(exchange, routing_key=routing_key)

    async def on_message(message: AbstractIncomingMessage) -> None:
        try:
            await handle(decode(message.body))
        except UnknownContract:
            logger.exception("Dropping a message no contract describes")
            await message.reject(requeue=False)
        except Exception:
            logger.exception("Handling a message failed, putting it back")
            await asyncio.sleep(1)
            await message.nack(requeue=True)
        else:
            await message.ack()

    await queue.consume(on_message)


async def first_time(session: AsyncSession, message_id: uuid.UUID) -> bool:
    """Record the message as handled; False when it was handled before. Call it in the transaction that handles the
    message, so the record and the effect stand or fall together."""
    recorded = await session.scalar(
        insert(ProcessedMessage)
        .values(message_id=message_id)
        .on_conflict_do_nothing()
        .returning(ProcessedMessage.message_id)
    )
    return recorded is not None
