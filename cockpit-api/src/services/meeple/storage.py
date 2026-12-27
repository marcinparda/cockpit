"""Recordings on disk, outside the container (`MEEPLE_RECORDINGS_PATH`, a bind mount that the backup copies)."""

from pathlib import Path
from uuid import UUID

from src.core.config import settings

# Accepted audio: the file name's extension and the type the browser sent must both say audio.
AUDIO_EXTENSIONS = {".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".opus", ".webm", ".flac", ".mp4", ".3gp"}
MAX_RECORDING_BYTES = 25 * 1024 * 1024


def _path(recording_id: UUID, extension: str) -> Path:
    return Path(settings.MEEPLE_RECORDINGS_PATH) / f"{recording_id}{extension}"


def path_of(recording_id: UUID, extension: str) -> Path:
    return _path(recording_id, extension)


def save(recording_id: UUID, extension: str, data: bytes) -> None:
    target = _path(recording_id, extension)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


def remove(recording_id: UUID, extension: str) -> None:
    _path(recording_id, extension).unlink(missing_ok=True)
