"""Business logic for the Meeple Narrator."""

import asyncio
from collections.abc import Sequence
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.meeple import formats, repository, storage
from src.services.meeple.models import NarratorGame, NarratorRecording
from src.services.meeple.schemas import GameResponse, NameChange, RecordingOrder, RecordingResponse

MAX_MB = storage.MAX_RECORDING_BYTES // (1024 * 1024)


def _to_response(game: NarratorGame) -> GameResponse:
    return GameResponse(
        id=game.id,
        name=game.name,
        recordings=[RecordingResponse.model_validate(r) for r in sorted(game.recordings, key=lambda r: r.position)],
    )


async def _game(db: AsyncSession, game_id: UUID) -> NarratorGame:
    game = await repository.get_game(db, game_id)
    if game is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found")
    return game


def _recording(game: NarratorGame, recording_id: UUID) -> NarratorRecording:
    recording = next((r for r in game.recordings if r.id == recording_id), None)
    if recording is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found")
    return recording


async def list_games(db: AsyncSession) -> list[GameResponse]:
    games: Sequence[NarratorGame] = await repository.list_games(db)
    return [_to_response(g) for g in games]


async def create_game(db: AsyncSession, data: NameChange) -> GameResponse:
    return _to_response(await repository.create_game(db, NarratorGame(name=data.name)))


async def rename_game(db: AsyncSession, game_id: UUID, data: NameChange) -> GameResponse:
    game = await _game(db, game_id)
    game.name = data.name
    return _to_response(await repository.save_game(db, game))


async def delete_game(db: AsyncSession, game_id: UUID) -> None:
    game = await _game(db, game_id)
    files = [(r.id, r.extension) for r in game.recordings]
    await repository.delete_game(db, game)
    for recording_id, extension in files:
        await asyncio.to_thread(storage.remove, recording_id, extension)


def _not_audio() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail=f"Only audio files are accepted ({', '.join(e.lstrip('.') for e in formats.ACCEPTED)})",
    )


async def add_recording(
    db: AsyncSession, game_id: UUID, file: UploadFile, duration_seconds: float | None = None
) -> GameResponse:
    game = await _game(db, game_id)
    extension = Path(file.filename or "").suffix.lower()
    if extension not in formats.ACCEPTED:
        raise _not_audio()
    data = await file.read(storage.MAX_RECORDING_BYTES + 1)
    if len(data) > storage.MAX_RECORDING_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"The recording is larger than {MAX_MB} MB",
        )
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The recording is empty")
    content_type = formats.audio_type(extension, data)
    if content_type is None:
        raise _not_audio()
    title = Path(file.filename or "").stem.strip()[:100] or "Recording"
    recording = NarratorRecording(
        game_id=game.id,
        name=title,
        position=len(game.recordings),
        extension=extension,
        content_type=content_type,
        size_bytes=len(data),
        duration_seconds=duration_seconds,
    )
    await repository.add_recording(db, game, recording)
    try:
        await asyncio.to_thread(storage.save, recording.id, extension, data)
        await repository.commit(db)
    except Exception:
        await repository.rollback(db)
        await asyncio.to_thread(storage.remove, recording.id, extension)
        raise
    return _to_response(game)


async def rename_recording(db: AsyncSession, game_id: UUID, recording_id: UUID, data: NameChange) -> GameResponse:
    game = await _game(db, game_id)
    _recording(game, recording_id).name = data.name
    return _to_response(await repository.save_game(db, game))


async def reorder_recordings(db: AsyncSession, game_id: UUID, data: RecordingOrder) -> GameResponse:
    game = await _game(db, game_id)
    by_id = {r.id: r for r in game.recordings}
    if sorted(data.recording_ids) != sorted(by_id):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The order must list every recording of the game exactly once",
        )
    for position, recording_id in enumerate(data.recording_ids):
        by_id[recording_id].position = position
    return _to_response(await repository.save_game(db, game))


async def delete_recording(db: AsyncSession, game_id: UUID, recording_id: UUID) -> None:
    game = await _game(db, game_id)
    recording = _recording(game, recording_id)
    extension = recording.extension
    remaining = sorted((r for r in game.recordings if r is not recording), key=lambda r: r.position)
    for position, kept in enumerate(remaining):
        kept.position = position
    await repository.delete_recording(db, game, recording)
    await asyncio.to_thread(storage.remove, recording_id, extension)


async def recording_file(db: AsyncSession, game_id: UUID, recording_id: UUID) -> tuple[Path, str]:
    game = await _game(db, game_id)
    recording = _recording(game, recording_id)
    path = storage.path_of(recording.id, recording.extension)
    if not await asyncio.to_thread(path.is_file):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="The recording's file is missing")
    return path, recording.content_type
