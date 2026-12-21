"""JWT encoding and decoding for access and refresh tokens. Pure functions: no database access."""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from jose import JWTError, jwt

from src.core.config import settings


def create_access_token_jwt(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Create a JWT access token."""
    to_encode = data.copy()

    if expires_delta:
        expire = datetime.now(UTC) + expires_delta
    else:
        expire = datetime.now(UTC) + timedelta(hours=settings.JWT_EXPIRE_HOURS)

    # Add standard claims
    to_encode.update(
        {
            "exp": expire,
            "iat": datetime.now(UTC),
            "jti": secrets.token_urlsafe(32),  # JWT ID for blacklist tracking
        }
    )

    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

    return encoded_jwt


def create_refresh_token_jwt(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Create a JWT refresh token."""
    to_encode = data.copy()

    if expires_delta:
        expire = datetime.now(UTC) + expires_delta
    else:
        expire = datetime.now(UTC) + timedelta(days=settings.JWT_REFRESH_EXPIRE_DAYS)

    # Add standard claims
    to_encode.update(
        {
            "exp": expire,
            "iat": datetime.now(UTC),
            "jti": secrets.token_urlsafe(32),  # JWT ID for blacklist tracking
            "token_type": "refresh",
        }
    )

    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

    return encoded_jwt


def _validate_token_format(token: str) -> None:
    """Validate basic JWT token format."""
    if not token or len(token.split(".")) != 3:
        raise JWTError("Invalid token format: not a valid JWT")


def _decode_jwt_payload(token: str) -> dict[str, Any]:
    """Decode JWT and extract payload."""
    return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])


def _validate_payload_claims(payload: dict[str, Any]) -> None:
    """Validate required JWT payload claims."""
    user_id: str | None = payload.get("sub")
    if user_id is None:
        raise JWTError("Token missing user identifier")


def decode_and_validate(token: str) -> dict[str, Any]:
    """Check the token's shape, decode and verify it, and require a `sub` claim. Raises JWTError."""
    _validate_token_format(token)
    payload = _decode_jwt_payload(token)
    _validate_payload_claims(payload)
    return payload


def extract_token_id(token: str) -> str | None:
    """Extract the JWT ID from a token without full verification."""
    try:
        # Decode without verification to get JTI
        payload = jwt.decode(
            token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM], options={"verify_signature": False}
        )
        return payload.get("jti")
    except JWTError:
        return None


def parse_token_payload(token: str) -> dict[str, Any]:
    """Parse token payload without database verification for lightweight operations."""
    try:
        return decode_and_validate(token)
    except JWTError:
        raise
    except ValueError as e:
        raise JWTError(f"Invalid token format: {e}")
    except Exception as e:
        raise JWTError(f"Token parsing failed: {e!s}") from e
