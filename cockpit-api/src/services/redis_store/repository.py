from collections.abc import Awaitable
from typing import cast

from redis.asyncio import Redis

from src.services.redis_store.schemas import StoreEnvelope

# redis-py types the JSON commands as sync even on the asyncio client, where they return awaitables:
# each call below is cast to the awaitable it really returns.


async def get_key(client: Redis, redis_key: str) -> StoreEnvelope | None:
    result = await cast(Awaitable[list[object] | None], client.json().get(redis_key, "$"))
    if not result:
        return None
    return StoreEnvelope.model_validate(result[0])


async def set_key(client: Redis, redis_key: str, envelope: StoreEnvelope) -> None:
    await cast(Awaitable[str | None], client.json().set(redis_key, "$", envelope.model_dump(mode="json")))


async def delete_key(client: Redis, redis_key: str) -> bool:
    result = await cast(Awaitable[int], client.json().delete(redis_key, "$"))
    return bool(result)


async def list_keys(client: Redis, pattern: str) -> list[str]:
    keys = await client.keys(pattern)
    return [k if isinstance(k, str) else k.decode() for k in keys]


async def list_all_keys(client: Redis) -> list[str]:
    keys = await client.keys("*:*:*")
    return [k if isinstance(k, str) else k.decode() for k in keys]
