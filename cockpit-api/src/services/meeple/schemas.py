"""Pydantic v2 request/response schemas for the Meeple Narrator."""

from uuid import UUID

from pydantic import BaseModel, Field, field_validator


def _clean_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Name must not be blank")
    return value


class NameChange(BaseModel):
    """A new name for a game or a recording."""

    name: str = Field(min_length=1, max_length=100)

    _strip = field_validator("name")(_clean_name)


class RecordingOrder(BaseModel):
    """Every recording id of a game, in the new order."""

    recording_ids: list[UUID] = Field(max_length=200)


class RecordingResponse(BaseModel):
    id: UUID
    name: str
    size_bytes: int
    content_type: str
    duration_seconds: float | None

    model_config = {"from_attributes": True}


class GameResponse(BaseModel):
    id: UUID
    name: str
    recordings: list[RecordingResponse]

    model_config = {"from_attributes": True}
