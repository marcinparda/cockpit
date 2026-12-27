"""Async SQLAlchemy repository for the Meeple Narrator.

No business logic — pure DB query layer.
"""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.meeple.models import NarratorGame, NarratorRecording


async def list_games(db: AsyncSession) -> Sequence[NarratorGame]:
    result = await db.execute(select(NarratorGame).order_by(NarratorGame.created_at, NarratorGame.name))
    return result.scalars().all()


async def get_game(db: AsyncSession, game_id: UUID) -> NarratorGame | None:
    result = await db.execute(select(NarratorGame).where(NarratorGame.id == game_id))
    return result.scalars().first()


async def create_game(db: AsyncSession, game: NarratorGame) -> NarratorGame:
    db.add(game)
    await db.commit()
    await db.refresh(game)
    return game


async def save_game(db: AsyncSession, game: NarratorGame) -> NarratorGame:
    await db.commit()
    await db.refresh(game)
    return game


async def delete_game(db: AsyncSession, game: NarratorGame) -> None:
    await db.delete(game)
    await db.commit()


async def add_recording(db: AsyncSession, game: NarratorGame, recording: NarratorRecording) -> NarratorRecording:
    """Insert the recording, so its id exists before the file is written."""
    game.recordings.append(recording)
    await db.flush()
    return recording


async def commit(db: AsyncSession) -> None:
    await db.commit()


async def rollback(db: AsyncSession) -> None:
    await db.rollback()


async def delete_recording(db: AsyncSession, game: NarratorGame, recording: NarratorRecording) -> None:
    game.recordings.remove(recording)
    for position, remaining in enumerate(game.recordings):
        remaining.position = position
    await db.commit()
