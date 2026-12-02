"""Per-IP backoff for failed password logins (in-memory, single API container).

Deliberately per IP, never per account: Cockpit has one owner, so an account lockout would
let an attacker lock the owner out.
"""

import time
from dataclasses import dataclass
from typing import Dict, Optional

FAILURE_THRESHOLD = 5      # failures before the first block
BASE_DELAY_SECONDS = 30    # first block; doubles with each further failure
MAX_DELAY_SECONDS = 900    # 15 minutes
FORGET_AFTER_SECONDS = 3600  # idle time after which an IP's failure count is dropped


@dataclass
class _Record:
    failures: int = 0
    blocked_until: float = 0.0
    last_failure: float = 0.0


class LoginThrottle:
    def __init__(self) -> None:
        self._records: Dict[str, _Record] = {}

    def retry_after(self, ip: str) -> Optional[int]:
        """Seconds the IP must still wait, or None when it may try."""
        record = self._records.get(ip)
        if not record:
            return None
        remaining = record.blocked_until - time.time()
        return max(1, int(remaining + 0.999)) if remaining > 0 else None

    def record_failure(self, ip: str) -> None:
        now = time.time()
        self._cleanup(now)
        record = self._records.setdefault(ip, _Record())
        record.failures += 1
        record.last_failure = now
        if record.failures >= FAILURE_THRESHOLD:
            exponent = record.failures - FAILURE_THRESHOLD
            delay = min(BASE_DELAY_SECONDS * (2 ** exponent), MAX_DELAY_SECONDS)
            record.blocked_until = now + delay

    def record_success(self, ip: str) -> None:
        self._records.pop(ip, None)

    def reset(self) -> None:
        self._records.clear()

    def _cleanup(self, now: float) -> None:
        stale = [ip for ip, r in self._records.items()
                 if r.blocked_until < now and now - r.last_failure > FORGET_AFTER_SECONDS]
        for ip in stale:
            del self._records[ip]


login_throttle = LoginThrottle()
