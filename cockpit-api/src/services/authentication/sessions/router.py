"""Session management endpoints for user login, logout, and user info."""

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from src.common.client_ip import get_client_ip
from src.common.mailer import Mailer, get_mailer, require_mailer
from src.core.database import get_db
from src.services.authentication.dependencies import get_current_user
from src.services.authentication.exception_utils import login_exception_handler, logout_exception_handler
from src.services.authentication.magic_links import schemas as magic_link_schemas
from src.services.authentication.magic_links import service as magic_links_service
from src.services.authentication.sessions import service
from src.services.authentication.sessions.schemas import LoginRequest, LoginResponse, LogoutResponse, UserInfoResponse
from src.services.users.models import User

router = APIRouter()


@router.post("/login", response_model=LoginResponse)
@login_exception_handler
async def login(
    login_request: LoginRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)
) -> LoginResponse:
    """Authenticate user with email and password."""
    return await service.login_user(
        db=db,
        email=login_request.email,
        password=login_request.password,
        response=response,
        client_ip=get_client_ip(request),
    )


@router.get("/me", response_model=UserInfoResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)) -> UserInfoResponse:
    """Get current authenticated user information."""
    return UserInfoResponse(
        user_id=UUID(str(current_user.id)),
        email=str(current_user.email),
        is_active=bool(current_user.is_active),
        password_changed=bool(current_user.password_changed),
        created_at=current_user.created_at.isoformat(),
    )


@router.post("/logout", response_model=LogoutResponse)
@logout_exception_handler
async def logout(
    response: Response,
    access_token_cookie: str | None = Cookie(None, alias="access_token"),
    refresh_token_cookie: str | None = Cookie(None, alias="refresh_token"),
    db: AsyncSession = Depends(get_db),
) -> LogoutResponse:
    return await service.logout(response, access_token_cookie, refresh_token_cookie, db)


@router.get("/magic-link/availability", response_model=magic_link_schemas.MagicLinkAvailabilityResponse)
async def magic_link_availability(
    mailer: Mailer | None = Depends(get_mailer),
) -> magic_link_schemas.MagicLinkAvailabilityResponse:
    """Whether magic links can be requested; the Login App hides its button when not."""
    return magic_link_schemas.MagicLinkAvailabilityResponse(available=mailer is not None)


@router.post("/magic-link/request", response_model=magic_link_schemas.MagicLinkRequestResponse)
@login_exception_handler
async def request_magic_link(
    body: magic_link_schemas.MagicLinkRequestBody,
    request: Request,
    background_tasks: BackgroundTasks,
    mailer: Mailer = Depends(require_mailer),
    db: AsyncSession = Depends(get_db),
) -> magic_link_schemas.MagicLinkRequestResponse:
    """Email a sign-in link and code. The answer is the same for every email address."""
    return await magic_links_service.request_link(
        db=db,
        mailer=mailer,
        background_tasks=background_tasks,
        email=body.email,
        redirect_uri=body.redirect_uri,
        client_ip=get_client_ip(request),
        user_agent=request.headers.get("user-agent", "unknown"),
    )


@router.post("/magic-link/preview", response_model=magic_link_schemas.MagicLinkPreviewResponse)
@login_exception_handler
async def preview_magic_link(
    body: magic_link_schemas.MagicLinkRedeemBody, db: AsyncSession = Depends(get_db)
) -> magic_link_schemas.MagicLinkPreviewResponse:
    """Who the link signs in, without using it up (opening the link page must not consume it)."""
    return await magic_links_service.preview_link(db, body.token)


@router.post("/magic-link/redeem", response_model=magic_link_schemas.MagicLinkRedeemResponse)
@login_exception_handler
async def redeem_magic_link(
    body: magic_link_schemas.MagicLinkRedeemBody, response: Response, db: AsyncSession = Depends(get_db)
) -> magic_link_schemas.MagicLinkRedeemResponse:
    """Sign in with the link token from the emailed URL."""
    return await magic_links_service.redeem_link(db, body.token, response)


@router.post("/magic-link/redeem-code", response_model=magic_link_schemas.MagicLinkRedeemResponse)
@login_exception_handler
async def redeem_magic_link_code(
    body: magic_link_schemas.MagicLinkRedeemCodeBody, response: Response, db: AsyncSession = Depends(get_db)
) -> magic_link_schemas.MagicLinkRedeemResponse:
    """Sign in with the 6-digit code, on the device that requested the link."""
    return await magic_links_service.redeem_code(db, body.request_id, body.code, response)
