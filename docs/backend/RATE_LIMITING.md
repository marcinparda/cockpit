# Rate limiting

In-memory (single API container, no Redis), implemented in `common/middleware/rate_limit.py`. Rules are `METHOD:path` → N requests per window; the default rules live in `RateLimitMiddleware._get_default_rules`. Per-IP rules key on the client IP below.

## Client IP

`common/client_ip.py::get_client_ip`, in order:

1. `CF-Connecting-IP` (set by Cloudflare at the tunnel edge).
2. The socket peer address.
3. `X-Forwarded-For` / `X-Real-IP` only when the peer is in `TRUSTED_PROXIES`; for `X-Forwarded-For` the right-most entry that is not itself a trusted proxy wins. The client-controlled first entry is never used.

`TRUSTED_PROXIES` (env, JSON list of IPs/CIDRs) defaults to loopback and the private/Docker ranges the tunnel connects from.

## Password logins

`POST /api/v1/auth/login` and `POST /oauth/authorize` share:

- A strict per-IP rule of 5 requests/min.
- A failure backoff (`common/login_throttle.py`): after 5 failed password attempts from one IP across both endpoints, that IP gets `429` + `Retry-After` — even with the correct password — for 30 s, doubling with each further failure up to 15 min. A successful login clears the counter; an IP idle for 1 h is forgotten.

Backoff is per IP, never per account: Cockpit has a single owner, so account lockout would let an attacker lock the owner out. The middleware does the blocking; the login endpoints record failures and successes.
