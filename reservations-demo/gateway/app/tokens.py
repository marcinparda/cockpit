"""The demo login: `<user id>.<expiry>.<signature>`, signed with HMAC-SHA256. No passwords."""

import hashlib
import hmac
import time
import uuid


def _sign(payload: str, secret: str) -> str:
    return hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


def issue(user_id: uuid.UUID, secret: str, ttl_seconds: int, now: float | None = None) -> tuple[str, int]:
    expires_at = int((time.time() if now is None else now) + ttl_seconds)
    payload = f"{user_id}.{expires_at}"
    return f"{payload}.{_sign(payload, secret)}", expires_at


def verify(token: str, secret: str, now: float | None = None) -> uuid.UUID | None:
    """The user id of a valid, unexpired token; `None` for anything else."""
    parts = token.split(".")
    if len(parts) != 3:
        return None
    raw_user_id, raw_expiry, signature = parts
    if not hmac.compare_digest(signature, _sign(f"{raw_user_id}.{raw_expiry}", secret)):
        return None
    try:
        user_id = uuid.UUID(raw_user_id)
        expires_at = int(raw_expiry)
    except ValueError:
        return None
    if (time.time() if now is None else now) >= expires_at:
        return None
    return user_id
