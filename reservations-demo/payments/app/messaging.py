"""The broker side: the outbox relay (publishes stored events) and the consumer (reads messages).

Reservations has the same file on purpose: the services share no code, only the contracts in `contracts/`.
"""

import asyncio
import json
import logging
import uuid
from collections.abc import Awaitable, Callable, Mapping
from datetime import UTC, datetime

import aio_pika
from aio_pika.abc import AbstractIncomingMessage, AbstractRobustConnection
from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app import config
from app.db import OutboxEvent, ProcessedMessage
from app.logs import current_request_id

logger = logging.getLogger(__name__)

EXCHANGE = "reservations-demo.events"
RELAY_BATCH = 50
RELAY_IDLE_SECONDS = 0.3
PUBLISH_TIMEOUT_SECONDS = 10
RETRIES_HEADER = "x-retries"
ERROR_HEADER = "x-error"


class Envelope(BaseModel):
    """The shape of every message: what happened (`type`, `version`, `data`) plus who and when."""

    message_id: uuid.UUID
    type: str
    version: int
    occurred_at: datetime
    data: dict[str, object]
    # The request that caused the event, so one reservation can be followed through the logs of every service.
    request_id: str | None = None


class UnknownContract(Exception):
    """A message whose type, version or data no contract of this service describes."""


def envelope(row: OutboxEvent) -> dict[str, object]:
    return {
        "message_id": str(row.id),
        "type": row.type,
        "version": row.version,
        "occurred_at": row.created_at.isoformat(),
        "data": row.payload,
        "request_id": row.request_id,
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


def retry_queue_name(queue_name: str, attempt: int) -> str:
    return f"{queue_name}.retry.{attempt}"


def dead_letter_queue_name(queue_name: str) -> str:
    return f"{queue_name}.dlq"


async def declare_queues(channel: aio_pika.abc.AbstractChannel, queue_name: str) -> aio_pika.abc.AbstractQueue:
    """Declare a work queue with its companions: one `.retry.<n>` queue per retry (nobody reads them; every message
    in `.retry.<n>` waits the same `x-message-ttl`, so none is held up behind a longer wait, then expires back into
    the work queue) and `.dlq` (the dead-letter queue, read by `python -m app.dlq`)."""
    for attempt in range(config.MAX_RETRIES):
        await channel.declare_queue(
            retry_queue_name(queue_name, attempt),
            durable=True,
            arguments={
                "x-message-ttl": round(retry_delay_seconds(attempt) * 1000),
                "x-dead-letter-exchange": "",
                "x-dead-letter-routing-key": queue_name,
            },
        )
    await channel.declare_queue(dead_letter_queue_name(queue_name), durable=True)
    return await channel.declare_queue(queue_name, durable=True)


def retry_delay_seconds(attempt: int) -> float:
    """The wait before retry number `attempt + 1`: it doubles each time (base, 2 * base, 4 * base, ...)."""
    return float(config.RETRY_BASE_DELAY_SECONDS * 2**attempt)


def _copy(message: AbstractIncomingMessage, headers: Mapping[str, object]) -> aio_pika.Message:
    return aio_pika.Message(
        message.body,
        message_id=message.message_id,
        content_type=message.content_type,
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        # aio_pika types header values as its own FieldValue union; ours (str, int) fit it, a Mapping[str, object] not.
        headers=headers,  # type: ignore[arg-type]
    )


async def _fail(
    channel: aio_pika.abc.AbstractChannel,
    queue_name: str,
    message: AbstractIncomingMessage,
    error: str,
    *,
    retry: bool = True,
) -> None:
    """Handling failed: send the message to wait for its next try, or to the dead-letter queue when it has had
    `MAX_RETRIES` retries, or at once when `retry` is False (a retry cannot help). Either way it leaves the work
    queue, so a message that keeps failing blocks no other."""
    raw = (message.headers or {}).get(RETRIES_HEADER, 0)
    attempt = raw if isinstance(raw, int) else 0
    # `x-death` is the broker's own record of each pass through a retry queue; it is not carried on.
    headers = {
        **{k: v for k, v in (message.headers or {}).items() if k != "x-death"},
        ERROR_HEADER: error[:500],
        RETRIES_HEADER: attempt + 1,
    }
    if retry and attempt < config.MAX_RETRIES:
        delay = retry_delay_seconds(attempt)
        logger.warning("Handling a message failed, retrying in %ss", delay, extra={"attempt": attempt + 1})
        await channel.default_exchange.publish(
            _copy(message, headers), routing_key=retry_queue_name(queue_name, attempt)
        )
    else:
        logger.error("Handling a message kept failing, dead-lettering it", extra={"attempts": attempt + 1})
        await channel.default_exchange.publish(_copy(message, headers), routing_key=dead_letter_queue_name(queue_name))
    await message.ack()


async def _fail_or_put_back(
    channel: aio_pika.abc.AbstractChannel,
    queue_name: str,
    message: AbstractIncomingMessage,
    error: str,
    *,
    retry: bool = True,
) -> None:
    try:
        await _fail(channel, queue_name, message, error, retry=retry)
    except Exception:
        logger.exception("Could not move a failed message, putting it back")
        await asyncio.sleep(1)
        await message.nack(requeue=True)


async def start_consumer(
    connection: AbstractRobustConnection,
    queue_name: str,
    routing_key: str,
    handle: Callable[[Envelope], Awaitable[None]],
) -> None:
    """Declare the durable queue, bind it to `routing_key` and call `handle` for each message, under the request id
    the message carries. A message no contract describes goes straight to the dead-letter queue, without retries.
    Any other failure is retried with a growing delay, up to `MAX_RETRIES` times, then the message lands in the
    dead-letter queue."""
    channel = await connection.channel()
    await channel.set_qos(prefetch_count=10)
    exchange = await channel.declare_exchange(EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
    queue = await declare_queues(channel, queue_name)
    await queue.bind(exchange, routing_key=routing_key)

    async def on_message(message: AbstractIncomingMessage) -> None:
        token = current_request_id.set(None)
        try:
            try:
                incoming = decode(message.body)
                current_request_id.set(incoming.request_id)
                await handle(incoming)
                logger.info("Handled a message", extra={"message_type": incoming.type, "queue": queue_name})
            except UnknownContract as error:
                logger.exception("A message no contract describes, dead-lettering it")
                await _fail_or_put_back(channel, queue_name, message, repr(error), retry=False)
            except Exception as error:
                logger.exception("Handling a message failed")
                await _fail_or_put_back(channel, queue_name, message, repr(error))
            else:
                await message.ack()
        finally:
            current_request_id.reset(token)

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
