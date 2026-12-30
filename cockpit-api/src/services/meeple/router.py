"""HTTP router for the Meeple Narrator.

Listening needs only a session (any logged-in User); managing needs the `meeple` Permission (ADR 0002).
"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.database import get_db
from src.services.authentication.dependencies import get_current_user
from src.services.authorization.permissions.dependencies import require_permission
from src.services.authorization.permissions.enums import Actions, Features
from src.services.meeple import service
from src.services.meeple.schemas import GameResponse, NameChange, RecordingOrder
from src.services.users.models import User

#: Longest length a recording may report: six hours.
MAX_DURATION_SECONDS = 6 * 60 * 60

router = APIRouter()


@router.get("/meeple/narrator/games", response_model=list[GameResponse])
async def list_games(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[GameResponse]:
    """Every game with its recordings in play order. Any logged-in User."""
    return await service.list_games(db)


@router.get("/meeple/narrator/games/{game_id}/recordings/{recording_id}/audio")
async def get_audio(
    game_id: UUID,
    recording_id: UUID,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    """The audio of one recording. Any logged-in User."""
    path, content_type = await service.recording_file(db, game_id, recording_id)
    return FileResponse(path, media_type=content_type, headers={"Cache-Control": "private"})


@router.post("/meeple/narrator/games", response_model=GameResponse, status_code=status.HTTP_201_CREATED)
async def create_game(
    data: NameChange,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.CREATE)),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    """Create a game."""
    return await service.create_game(db, data)


@router.patch("/meeple/narrator/games/{game_id}", response_model=GameResponse)
async def rename_game(
    game_id: UUID,
    data: NameChange,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    """Rename a game."""
    return await service.rename_game(db, game_id, data)


@router.delete("/meeple/narrator/games/{game_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_game(
    game_id: UUID,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.DELETE)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a game and its recordings, files included."""
    await service.delete_game(db, game_id)


@router.post(
    "/meeple/narrator/games/{game_id}/recordings", response_model=GameResponse, status_code=status.HTTP_201_CREATED
)
async def add_recording(
    game_id: UUID,
    file: Annotated[UploadFile, File()],
    duration_seconds: Annotated[float | None, Form(gt=0, le=MAX_DURATION_SECONDS)] = None,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.CREATE)),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    """Upload an audio file as the game's last recording, named after the file.

    `duration_seconds` is the length the browser measured before uploading; it is optional.
    """
    return await service.add_recording(db, game_id, file, duration_seconds)


@router.put("/meeple/narrator/games/{game_id}/order", response_model=GameResponse)
async def reorder_recordings(
    game_id: UUID,
    data: RecordingOrder,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    """Put the game's recordings in a new order."""
    return await service.reorder_recordings(db, game_id, data)


@router.patch("/meeple/narrator/games/{game_id}/recordings/{recording_id}", response_model=GameResponse)
async def rename_recording(
    game_id: UUID,
    recording_id: UUID,
    data: NameChange,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.UPDATE)),
    db: AsyncSession = Depends(get_db),
) -> GameResponse:
    """Rename a recording."""
    return await service.rename_recording(db, game_id, recording_id, data)


@router.delete("/meeple/narrator/games/{game_id}/recordings/{recording_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recording(
    game_id: UUID,
    recording_id: UUID,
    _: User = Depends(require_permission(Features.MEEPLE, Actions.DELETE)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete one recording, its file included."""
    await service.delete_recording(db, game_id, recording_id)
