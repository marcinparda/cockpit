"""Magic link sign-in: request a link and code by email, redeem either for a Session."""

import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta
from typing import NoReturn
from urllib.parse import quote, urlsplit
from uuid import UUID

from fastapi import BackgroundTasks, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.common.mailer import Email, Mailer
from src.core.config import settings
from src.services.authentication.magic_links import repository
from src.services.authentication.magic_links.decoys import Decoy, Decoys
from src.services.authentication.magic_links.models import MagicLinkRequest
from src.services.authentication.magic_links.schemas import (
    MagicLinkPreviewResponse,
    MagicLinkRedeemResponse,
    MagicLinkRequestResponse,
)
from src.services.authentication.sessions.cookie_utils import set_auth_cookies
from src.services.authentication.tokens import service as tokens_service
from src.services.users import service as users_service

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

# Stand-ins for the requests of addresses that get no email; see decoys.py.
decoys = Decoys(lifetime=timedelta(minutes=EXPIRY_MINUTES), max_per_window=MAX_EMAILS_PER_WINDOW)


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def _now() -> datetime:
    """Naive UTC, like the token tables' expiry columns."""
    return datetime.now(UTC).replace(tzinfo=None)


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
    if settings.is_production:
        return url.scheme == "https" and (hostname == PRODUCTION_DOMAIN or hostname.endswith(f".{PRODUCTION_DOMAIN}"))
    return url.scheme == "http" and hostname == "localhost"


def _login_app_url() -> str:
    """Base URL of the Login App for emailed links."""
    if settings.LOGIN_APP_URL:
        return settings.LOGIN_APP_URL.rstrip("/")
    return "https://login.parda.me" if settings.is_production else "http://localhost:4202"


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
    """HTML-escape text that came from the request (the browser's user agent)."""
    return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


async def request_link(
    db: AsyncSession,
    mailer: Mailer,
    background_tasks: BackgroundTasks,
    email: str,
    redirect_uri: str | None,
    client_ip: str,
    user_agent: str,
) -> MagicLinkRequestResponse:
    """Email a link and code to an active User; answer identically for everyone else.

    Everyone else gets a decoy `request_id`, which answers codes as a real one does. Past
    MAX_EMAILS_PER_WINDOW requests in the window, no email is sent and the answer stays the same.
    The email goes out after the answer, so its sending time doesn't show that the address has an account.
    """
    now = _now()
    user = await users_service.get_user_by_email(db, email)
    if not user or not bool(user.is_active):
        return MagicLinkRequestResponse(detail=REQUESTED_DETAIL, request_id=decoys.issue(email, now))

    user_id = UUID(str(user.id))
    if (
        await repository.count_created_since(db, user_id, now - timedelta(minutes=EXPIRY_MINUTES))
        >= MAX_EMAILS_PER_WINDOW
    ):
        return MagicLinkRequestResponse(detail=REQUESTED_DETAIL, request_id=decoys.issue_past_cap(now))

    token = secrets.token_urlsafe(32)
    code = f"{secrets.randbelow(1_000_000):06d}"
    await repository.cancel_open_for_user(db, user_id)
    stored = await repository.create(
        db,
        user_id=user_id,
        token_hash=_hash(token),
        code_hash=_hash(code),
        redirect_uri=redirect_uri if is_allowed_redirect_uri(redirect_uri) else None,
        expires_at=now + timedelta(minutes=EXPIRY_MINUTES),
    )

    link = f"{_login_app_url()}/magic-link?token={quote(token)}"
    background_tasks.add_task(_send, mailer, _build_email(str(user.email), link, code, client_ip, user_agent))
    return MagicLinkRequestResponse(detail=REQUESTED_DETAIL, request_id=UUID(str(stored.id)))


async def _send(mailer: Mailer, email: Email) -> None:
    """Send after the answer has gone; a failure is only logged, the answer already went out."""
    try:
        await mailer.send(email)
    except Exception:
        logger.exception("Sending the magic link email failed")


def _ensure_open(request: MagicLinkRequest) -> None:
    """Raise 410 with the reason when the request can no longer be redeemed."""
    _raise_if_closed(bool(request.is_used), bool(request.is_cancelled), request.expires_at)


def _raise_if_closed(is_used: bool, is_cancelled: bool, expires_at: datetime) -> None:
    if is_used:
        reason = LINK_USED
    elif is_cancelled:
        reason = LINK_CANCELLED
    elif expires_at <= _now():
        reason = LINK_EXPIRED
    else:
        return
    raise HTTPException(status_code=status.HTTP_410_GONE, detail=reason)


async def _start_session(db: AsyncSession, request: MagicLinkRequest, response: Response) -> MagicLinkRedeemResponse:
    """Use the request up and set the Session cookies, as a password login does."""
    user = await users_service.get_user_by_id(db, UUID(str(request.user_id)))
    if not bool(user.is_active):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    if not await repository.mark_used(db, UUID(str(request.id))):
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_USED)
    access_token, refresh_token = await tokens_service.create_tokens_with_storage(
        user_id=UUID(str(user.id)), email=str(user.email), db=db
    )
    set_auth_cookies(response, access_token, refresh_token)
    return MagicLinkRedeemResponse(detail="Login successful", redirect_uri=request.redirect_uri)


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
    """Redeem the 6-digit code; the MAX_WRONG_CODES-th wrong one cancels the request.

    An attempt is counted before the code is checked, so parallel guesses can't check more than
    MAX_WRONG_CODES codes between them.
    """
    if decoy := decoys.get(request_id):
        _refuse_code_for_decoy(request_id, decoy)

    request = await repository.get_by_id(db, request_id)
    if not request:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=CODE_WRONG)
    _ensure_open(request)

    attempt = await repository.take_code_attempt(db, request_id, MAX_WRONG_CODES)
    if attempt is None:
        # Guesses running alongside this one took the last attempts; the last of them cancels the request.
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    _raise_if_closed(attempt.is_used, attempt.is_cancelled, attempt.expires_at)

    if not hmac.compare_digest(_hash(code.strip()), str(request.code_hash)):
        if attempt.number >= MAX_WRONG_CODES:
            await repository.cancel(db, request_id)
        raise _wrong_code(attempt.number)

    return await _start_session(db, request, response)


def _refuse_code_for_decoy(request_id: UUID, decoy: Decoy) -> NoReturn:
    """Answer a code for a decoy as `redeem_code` answers a wrong code for a stored request."""
    _raise_if_closed(False, decoy.is_cancelled, decoy.expires_at)
    attempt = decoys.take_code_attempt(request_id, MAX_WRONG_CODES)
    if attempt is None:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    if attempt >= MAX_WRONG_CODES:
        decoys.cancel(request_id)
    raise _wrong_code(attempt)


def _wrong_code(attempt: int) -> HTTPException:
    if attempt >= MAX_WRONG_CODES:
        return HTTPException(status_code=status.HTTP_410_GONE, detail=LINK_CANCELLED)
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=CODE_WRONG)


async def delete_expired(db: AsyncSession) -> int:
    """Remove requests (and decoys) past their expiry; called by the token cleanup."""
    now = _now()
    decoys.forget_expired(now)
    return await repository.delete_expired(db, now)
