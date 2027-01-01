"""JWT token validation middleware."""

import logging

from fastapi import Request, status
from jose import JWTError
from sqlalchemy.exc import SQLAlchemyError as DatabaseError
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp

from src.core.database import async_session_maker
from src.services.authentication.tokens import jwt_codec
from src.services.authentication.tokens import service as tokens_service


class JWTValidationMiddleware(BaseHTTPMiddleware):
    """Middleware to validate JWT tokens using database token tracking."""

    def __init__(self, app: ASGIApp, exclude_paths: list[str] | None = None) -> None:
        super().__init__(app)
        self.exclude_paths = (
            [
                "/health",
                "/",
                "/api/docs",
                "/openapi.json",
                "/api/v1/auth/login",
                "/api/v1/auth/refresh",
                "/docs",
                "/api/v1/health/cleanup",
                "/api/v1/health/tokens/statistics",
                "/api/v1/health/cleanup/manual",
                "/api/v1/health/cleanup/dry-run",
                "/.well-known/oauth-authorization-server",
                "/oauth/authorize",
                "/oauth/token",
                "/oauth/clients",
            ]
            if not exclude_paths
            else exclude_paths
        )

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        """Process request with JWT validation using database token tracking."""
        if request.url.path in self.exclude_paths:
            return await call_next(request)

        if request.method == "OPTIONS":
            return await call_next(request)

        token = request.cookies.get("access_token")

        if not token:
            return await call_next(request)

        token_id = jwt_codec.extract_token_id(token)
        if token_id:
            try:
                async with async_session_maker() as db:
                    is_valid = await tokens_service.is_access_token_valid(db, token_id)
                    if not is_valid:
                        return JSONResponse(
                            status_code=status.HTTP_401_UNAUTHORIZED,
                            content={"detail": "Token has been invalidated or expired"},
                            headers={"WWW-Authenticate": "Bearer"},
                        )

                    await tokens_service.update_access_token_last_used_timestamp(db, token_id)

            except DatabaseError:
                logging.getLogger(__name__).exception("Database error during token validation")
            except JWTError as jwt_error:
                logging.getLogger(__name__).warning("JWT error during token validation: %s", type(jwt_error).__name__)

        return await call_next(request)
