"""ORM models for the Meeple Narrator: games and their recordings (the audio itself lives on disk)."""

from uuid import UUID

from sqlalchemy import BigInteger, Float, ForeignKey, Integer, String, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.common.models import BaseModel


class NarratorGame(BaseModel):
    """A game whose recordings the Narrator plays in order. Shared by every User."""

    __tablename__ = "narrator_games"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)

    recordings: Mapped[list["NarratorRecording"]] = relationship(
        "NarratorRecording",
        back_populates="game",
        cascade="all, delete-orphan",
        order_by="NarratorRecording.position",
        lazy="selectin",
        init=False,
    )


class NarratorRecording(BaseModel):
    """One recording of a game. The file is `<MEEPLE_RECORDINGS_PATH>/<id><extension>`."""

    __tablename__ = "narrator_recordings"

    id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        server_default=text("uuid_generate_v4()"),
        init=False,
    )
    game_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("narrator_games.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    extension: Mapped[str] = mapped_column(String(10), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    """Length in seconds, as the uploading browser measured it; None when it could not."""
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)

    game: Mapped[NarratorGame] = relationship("NarratorGame", back_populates="recordings", init=False)
