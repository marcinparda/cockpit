"""Magic link request model."""

from datetime import datetime
from uuid import UUID as UUIDType

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from src.common.models import BaseModel


class MagicLinkRequest(BaseModel):
    """One request for a magic link: a link token and a 6-digit code, both stored only as SHA-256 hashes."""

    __tablename__ = "magic_link_requests"

    id: Mapped[UUIDType] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, server_default=text("uuid_generate_v4()"), init=False
    )
    user_id: Mapped[UUIDType] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True, init=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True, init=False)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False, init=False)
    # Codes checked against this request, the right one included (it ends the request anyway).
    code_attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, init=False)
    redirect_uri: Mapped[str | None] = mapped_column(String(2048), nullable=True, default=None, init=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True, init=False)
    is_used: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, init=False)
    is_cancelled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, init=False)
