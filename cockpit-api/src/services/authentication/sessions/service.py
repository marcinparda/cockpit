"""Session management service."""

from typing import Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Response, HTTPException, status

from src.common.login_throttle import login_throttle
from src.services.users.models import User
from src.services.users import service as users_service
from src.services.authentication.sessions.schemas import LoginResponse, LogoutResponse
from src.services.authentication.tokens import service as tokens_service
from src.services.authentication.sessions.cookie_utils import set_auth_cookies, clear_auth_cookies
from src.services.authentication.passwords import service as passwords_service


async def login_user(db: AsyncSession, email: str, password: str, response: Response,
                     client_ip: Optional[str] = None) -> LoginResponse:
    """
    Complete login flow for user authentication with tokens.

    Args:
        db: Database session
        email: User's email address
        password: Plain text password
        response: FastAPI response object for setting cookies
        client_ip: Client IP, used to record failures/successes for login backoff

    Returns:
        LoginResponse with success message

    Raises:
        HTTPException: If authentication fails
    """
    user = await authenticate_user(db, email, password)

    if not user:
        if client_ip:
            login_throttle.record_failure(client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if client_ip:
        login_throttle.record_success(client_ip)

    access_token, refresh_token = await tokens_service.create_tokens_with_storage(
        user_id=UUID(str(user.id)),
        email=str(user.email),
        db=db
    )

    set_auth_cookies(response, access_token, refresh_token)

    return LoginResponse(detail="Login successful")


async def logout(response, access_token_cookie: Optional[str], refresh_token_cookie: Optional[str], db: AsyncSession) -> LogoutResponse:
    """Logout the user by invalidating their tokens and clearing cookies."""
    if access_token_cookie:
        await tokens_service.invalidate_token(access_token_cookie, db)

    if refresh_token_cookie:
        await tokens_service.invalidate_token(refresh_token_cookie, db)

    clear_auth_cookies(response)

    return LogoutResponse(detail="Logout successful")


async def authenticate_user(db: AsyncSession, email: str, password: str) -> Optional[User]:
    """
    Authenticate a user by email and password.

    Args:
        db: Database session
        email: User's email address
        password: Plain text password

    Returns:
        User object if authentication successful, None otherwise
    """
    user = await users_service.get_user_by_email(db, email)

    if not user:
        return None

    if bool(user.is_active) is False:
        return None

    if not passwords_service.verify_password(password, str(user.password_hash)):
        return None

    return user
