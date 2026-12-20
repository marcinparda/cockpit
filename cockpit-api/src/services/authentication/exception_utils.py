"""Exception handling utilities for authentication endpoints."""

import logging
from collections.abc import Callable
from functools import wraps
from typing import Any

from fastapi import HTTPException, status

logger = logging.getLogger(__name__)


# The decorator wraps any async service function, so its signature is generic and untyped on purpose.
def handle_auth_exceptions(service_name: str) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    """
    Decorator to handle common authentication service exceptions.

    Args:
        service_name: Name of the service for error messages
    """

    def decorator(func: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(func)
        async def wrapper(*args: Any, **kwargs: Any) -> Any:
            try:
                return await func(*args, **kwargs)
            except HTTPException:
                # Re-raise HTTP exceptions as-is
                raise
            except Exception:
                # Log unexpected errors and return generic message
                logger.exception("%s service failed", service_name)
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=f"{service_name} service temporarily unavailable",
                )

        return wrapper

    return decorator


# Common exception handlers for specific services
login_exception_handler = handle_auth_exceptions("Login")
password_change_exception_handler = handle_auth_exceptions("Password change")
token_refresh_exception_handler = handle_auth_exceptions("Token refresh")
logout_exception_handler = handle_auth_exceptions("Logout")
