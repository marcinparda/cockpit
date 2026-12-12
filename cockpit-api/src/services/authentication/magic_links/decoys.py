"""Decoy requests: what stands behind the `request_id` of an address that gets no email.

The request endpoint answers every address with a `request_id`. For an unknown or inactive address,
or one past the email cap, nothing is stored, so a decoy stands in for the request. It expires, is
cancelled by a newer request for the same address and by the 5th wrong code, as a stored request is,
so redeeming codes against a `request_id` can't tell whether the address has an account.

Decoys live in this process only and are lost on restart: the API runs a single worker.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from uuid import UUID, uuid4


@dataclass
class Decoy:
    email: str | None  # None: issued past the cap, which a newer request does not cancel
    created_at: datetime
    expires_at: datetime
    code_attempts: int = 0
    is_cancelled: bool = False


class Decoys:
    """In-memory decoys. No method awaits, so on the event loop each one runs whole."""

    def __init__(self, lifetime: timedelta, max_per_window: int) -> None:
        self._lifetime = lifetime
        self._max_per_window = max_per_window
        self._by_id: dict[UUID, Decoy] = {}

    def issue(self, email: str, now: datetime) -> UUID:
        """Stand in for a request for `email`, mirroring `request_link` for an active User.

        Within the cap a decoy cancels the address's open ones; past it, it cancels nothing.
        """
        since = now - self._lifetime
        recent = [d for d in self._by_id.values() if d.email == email and d.created_at >= since]
        if len(recent) >= self._max_per_window:
            return self.issue_past_cap(now)
        for decoy in self._by_id.values():
            if decoy.email == email:
                decoy.is_cancelled = True
        return self._add(Decoy(email=email, created_at=now, expires_at=now + self._lifetime))

    def issue_past_cap(self, now: datetime) -> UUID:
        """Stand in for a request past the cap: no request was stored and none was cancelled."""
        return self._add(Decoy(email=None, created_at=now, expires_at=now + self._lifetime))

    def get(self, request_id: UUID) -> Decoy | None:
        return self._by_id.get(request_id)

    def take_code_attempt(self, request_id: UUID, max_attempts: int) -> int | None:
        """Count one code attempt and return its number, or None when all are taken."""
        decoy = self._by_id[request_id]
        if decoy.code_attempts >= max_attempts:
            return None
        decoy.code_attempts += 1
        return decoy.code_attempts

    def cancel(self, request_id: UUID) -> None:
        self._by_id[request_id].is_cancelled = True

    def forget_expired(self, before: datetime) -> None:
        """Drop decoys past their expiry, as the token cleanup deletes expired requests."""
        self._by_id = {rid: d for rid, d in self._by_id.items() if d.expires_at > before}

    def _add(self, decoy: Decoy) -> UUID:
        request_id = uuid4()
        self._by_id[request_id] = decoy
        return request_id
