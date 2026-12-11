"""Magic link sign-in: request a link and code by email, redeem either for a Session."""

import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import quote, urlsplit
from uuid import UUID, uuid4

from fastapi import HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.common.mailer import Email, Mailer
from src.core.config import settings
from src.services.authentication.magic_links import repository
from src.services.authentication.magic_links.models import MagicLinkRequest
from src.services.authentication.magic_links.schemas import (
    MagicLinkPreviewResponse,
    MagicLinkRedeemResponse,
    MagicLinkRequestResponse,
)
from src.services.authentication.sessions.cookie_utils import set_auth_cookies
from src.services.authentication.tokens import service as tokens_service
from src.services.users import service as users_service
from src.services.users.models import User

logger = logging.getLogger(__name__)

EXPIRY_MINUTES = 15
MAX_EMAILS_PER_WINDOW = 3  # per address, per EXPIRY_MINUTES
MAX_WRONG_CODES = 5
PRODUCTION_DOMAIN = "parda.me"
REQUESTED_DETAIL = "If that email has an account, a link is on its way"

# `detail` values of the 410 / 400 answers, which the Login App maps to messages.
LINK_INVALID = "link_invalid"
LINK_EXPIRED = "link_expired"
LINK_USED = "link_used"
LINK_CANCELLED = "link_cancelled"
CODE_WRONG = "code_wrong"


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def _now() -> datetime:
    """Naive UTC, like the token tables' expiry columns."""
    return datetime.now(UTC).replace(tzinfo=None)


def is_available() -> bool:
    """Magic links work when mail is configured, or in any environment but production (the email is logged)."""
    return bool(settings.SMTP_HOST) or settings.ENVIRONMENT != "production"


def is_allowed_redirect_uri(raw: str | None) -> bool:
    """The same allow-list as the Login App's `resolveRedirectTarget`.

    Production: https on parda.me or a subdomain. Otherwise: http on localhost. No credentials in the URL.
    """
    if not raw:
        return False
    try:
        url = urlsplit(raw)
        hostname = url.hostname
    except ValueError:
        return False
    if url.username or url.password or not hostname:
        return False
    if settings.ENVIRONMENT == "production":
        return url.scheme == "https" and (hostname == PRODUCTION_DOMAIN or hostname.endswith(f".{PRODUCTION_DOMAIN}"))
    return url.scheme == "http" and hostname == "localhost"


def _login_app_url() -> str:
    if settings.LOGIN_APP_URL:
        return settings.LOGIN_APP_URL.rstrip("/")
    return "https://login.parda.me" if settings.ENVIRONMENT == "production" else "http://localhost:4202"


def _build_email(to: str, link: str, code: str, client_ip: str, user_agent: str) -> Email:
    subject = "Your Cockpit sign-in link"
    text = (
        f"Sign in to Cockpit: {link}\n\n"
        f"Or enter this code on the device that asked: {code}\n\n"
        f"The link and the code work once and expire in {EXPIRY_MINUTES} minutes.\n\n"
        f"Asked from IP address {client_ip} with browser: {user_agent}\n\n"
        "If you didn't ask for this, ignore this email."
    )
    html = (
        f'<p><a href="{link}">Sign in to Cockpit</a></p>'
        f"<p>Or enter this code on the device that asked: <strong>{code}</strong></p>"
        f"<p>The link and the code work once and expire in {EXPIRY_MINUTES} minutes.</p>"
        f"<p>Asked from IP address {_escape(client_ip)} with browser: {_escape(user_agent)}</p>"
        "<p>If you didn't ask for this, ignore this email.</p>"
    )
    return Email(to=to, subject=subject, text=text, html=html)


def _escape(value: str) -> str:
    return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


async def request_link(
    db: AsyncSession,
    mailer: Mailer,
    email: str,
    redirect_uri: str | None,
    client_ip: str,
    user_agent: str,
) -> MagicLinkRequestResponse:
    """Email a link and code to an active User; answer identically for everyone else.

    Past MAX_EMAILS_PER_WINDOW requests in the window, no email is sent and the answer stays the same.
    """
    answer = MagicLinkRequestResponse(detail=REQUESTED_DETAIL, request_id=uuid4())

    user = await users_service.get_user_by_email(db, email)
    if not user or not bool(user.is_active):
        return answer

    user_id = UUID(str(user.id))
    since = _now() - timedelta(minutes=EXPIRY_MINUTES)
    if await repository.count_created_since(db, user_id, since) >= MAX_EMAILS_PER_WINDOW:
        return answer

    token = secrets.token_urlsafe(32)
    code = f"{secrets.randbelow(1_000_000):06d}"
    await repository.cancel_open_for_user(db, user_id)
    stored = await repository.create(
        db,
        user_id=user_id,
        token_hash=_hash(token),
        code_hash=_hash(code),
        redirect_uri=redirect_uri if is_allowed_redirect_uri(redirect_uri) else None,
        expires_at=_now() + timedelta(minutes=EXPIRY_MINUTES),
    )

    link = f"{_login_app_url()}/magic-link?token={quote(token)}"
    try:
        await mailer.send(_build_email(str(user.email), link, code, client_ip, user_agent))
    except Exception:
        # The answer must not reveal that this address has an account.
        logger.exception("Sending the magic link email failed")

    return MagicLinkRequestResponse(detail=REQUESTED_DETAIL, request_id=UUID(str(stored.id)))


def _ensure_open(request: MagicLinkRequest) -> None:
    """Raise 410 with the reason when the request can no longer be redeemed."""
    if bool(request.is_used):
        reason = LINK_USED
    elif bool(request.is_cancelled):
        reason = LINK_CANCELLED
    elif request.expires_at <= _now():
        reason = LINK_EXPIRED
    else:
        return
    raise HTTPException(status_code=status.HTTP_410_GONE, detail=reason)


async def _start_session(db: AsyncSession, request: MagicLinkRequest, response: Response) -> MagicLinkRedeemResponse:
    """Use the request up and set the Session cookies, as a password login does."""
    user = await users_service.get_user_by_id(db, UUID(str(request.user_id)))
    if not user or not bool(user.is_active):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    if not await repository.mark_used(db, UUID(str(request.id))):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_USED)
    return await _issue_session(db, user, request.redirect_uri, response)


async def _issue_session(
    db: AsyncSession, user: User, redirect_uri: str | None, response: Response
) -> MagicLinkRedeemResponse:
    access_token, refresh_token = await tokens_service.create_tokens_with_storage(
        user_id=UUID(str(user.id)), email=str(user.email), db=db
    )
    set_auth_cookies(response, access_token, refresh_token)
    return MagicLinkRedeemResponse(detail="Login successful", redirect_uri=redirect_uri)


def _mask_email(email: str) -> str:
    """`owner@parda.me` -> `o…@…`: enough to recognise the account, not to learn it."""
    return f"{email[:1]}…@…"


async def preview_link(db: AsyncSession, token: str) -> MagicLinkPreviewResponse:
    """Check the link without using it up, so a mail scanner opening the page can't consume it."""
    request = await repository.get_by_token_hash(db, _hash(token))
    if not request:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_INVALID)
    _ensure_open(request)
    user = await users_service.get_user_by_id(db, UUID(str(request.user_id)))
    if not bool(user.is_active):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    return MagicLinkPreviewResponse(email_hint=_mask_email(str(user.email)))


async def redeem_link(db: AsyncSession, token: str, response: Response) -> MagicLinkRedeemResponse:
    """Redeem the link token: set the Session cookies and use the whole request up."""
    request = await repository.get_by_token_hash(db, _hash(token))
    if not request:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_INVALID)
    _ensure_open(request)
    return await _start_session(db, request, response)


async def redeem_code(db: AsyncSession, request_id: UUID, code: str, response: Response) -> MagicLinkRedeemResponse:
    """Redeem the 6-digit code; the MAX_WRONG_CODES-th wrong one cancels the request."""
    request = await repository.get_by_id(db, request_id)
    if not request:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=CODE_WRONG)
    _ensure_open(request)

    if not hmac.compare_digest(_hash(code.strip()), str(request.code_hash)):
        wrong = await repository.record_wrong_code(db, request_id)
        if wrong >= MAX_WRONG_CODES:
            await repository.cancel(db, request_id)
            raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=CODE_WRONG)

    return await _start_session(db, request, response)


async def delete_expired(db: AsyncSession) -> int:
    """Remove requests past their expiry; called by the token cleanup."""
    return await repository.delete_expired(db, _now())
