"""Magic link schemas."""

from uuid import UUID

from pydantic import BaseModel, EmailStr


class MagicLinkAvailabilityResponse(BaseModel):
    """Whether magic links can be requested (mail is configured, or this is development)."""

    available: bool


class MagicLinkRequestBody(BaseModel):
    email: EmailStr
    redirect_uri: str | None = None


class MagicLinkRequestResponse(BaseModel):
    """The same answer for every email; `request_id` is what the code is redeemed against."""

    detail: str
    request_id: UUID


class MagicLinkRedeemBody(BaseModel):
    token: str


class MagicLinkPreviewResponse(BaseModel):
    """What the link page shows before the click: the email, masked."""

    email_hint: str


class MagicLinkRedeemCodeBody(BaseModel):
    request_id: UUID
    code: str


class MagicLinkRedeemResponse(BaseModel):
    detail: str
    redirect_uri: str | None = None
