"""Magic link request queries."""

from datetime import datetime
from typing import NamedTuple
from uuid import UUID

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.authentication.magic_links.models import MagicLinkRequest


async def create(
    db: AsyncSession, user_id: UUID, token_hash: str, code_hash: str, redirect_uri: str | None, expires_at: datetime
) -> MagicLinkRequest:
    """Store a new request."""
    request = MagicLinkRequest()
    request.user_id = user_id
    request.token_hash = token_hash
    request.code_hash = code_hash
    request.redirect_uri = redirect_uri
    request.expires_at = expires_at
    db.add(request)
    await db.commit()
    await db.refresh(request)
    return request


async def get_by_id(db: AsyncSession, request_id: UUID) -> MagicLinkRequest | None:
    result = await db.execute(select(MagicLinkRequest).where(MagicLinkRequest.id == request_id))
    return result.scalar_one_or_none()


async def get_by_token_hash(db: AsyncSession, token_hash: str) -> MagicLinkRequest | None:
    result = await db.execute(select(MagicLinkRequest).where(MagicLinkRequest.token_hash == token_hash))
    return result.scalar_one_or_none()


async def count_created_since(db: AsyncSession, user_id: UUID, since: datetime) -> int:
    """Count the user's requests created at or after `since`, cancelled ones included."""
    result = await db.execute(
        select(func.count(MagicLinkRequest.id)).where(
            MagicLinkRequest.user_id == user_id, MagicLinkRequest.created_at >= since
        )
    )
    return result.scalar() or 0


async def cancel_open_for_user(db: AsyncSession, user_id: UUID) -> None:
    """Cancel the user's requests that are neither used nor cancelled."""
    await db.execute(
        update(MagicLinkRequest)
        .where(
            MagicLinkRequest.user_id == user_id,
            MagicLinkRequest.is_used == False,
            MagicLinkRequest.is_cancelled == False,
        )
        .values(is_cancelled=True)
    )
    await db.commit()


async def mark_used(db: AsyncSession, request_id: UUID) -> bool:
    """Use the request up. False when it was already used or cancelled, so only one caller wins."""
    result = await db.execute(
        update(MagicLinkRequest)
        .where(
            MagicLinkRequest.id == request_id,
            MagicLinkRequest.is_used == False,
            MagicLinkRequest.is_cancelled == False,
        )
        .values(is_used=True)
    )
    await db.commit()
    return result.rowcount == 1


class CodeAttempt(NamedTuple):
    """One counted code attempt and the request's state as the count was taken."""

    number: int
    is_used: bool
    is_cancelled: bool
    expires_at: datetime


async def take_code_attempt(db: AsyncSession, request_id: UUID, max_attempts: int) -> CodeAttempt | None:
    """Count one code attempt, or return None when all `max_attempts` are taken.

    One conditional UPDATE: Postgres locks the row and re-checks the limit for each writer, so parallel
    guesses each get their own number and no more than `max_attempts` codes are ever checked.
    """
    result = await db.execute(
        update(MagicLinkRequest)
        .where(MagicLinkRequest.id == request_id, MagicLinkRequest.code_attempt_count < max_attempts)
        .values(code_attempt_count=MagicLinkRequest.code_attempt_count + 1)
        .returning(
            MagicLinkRequest.code_attempt_count,
            MagicLinkRequest.is_used,
            MagicLinkRequest.is_cancelled,
            MagicLinkRequest.expires_at,
        )
    )
    await db.commit()
    row = result.one_or_none()
    return CodeAttempt(*row) if row else None


async def cancel(db: AsyncSession, request_id: UUID) -> None:
    await db.execute(update(MagicLinkRequest).where(MagicLinkRequest.id == request_id).values(is_cancelled=True))
    await db.commit()


async def delete_expired(db: AsyncSession, before_date: datetime) -> int:
    """Delete requests that expired before the given date."""
    result = await db.execute(delete(MagicLinkRequest).where(MagicLinkRequest.expires_at <= before_date))
    await db.commit()
    return result.rowcount
