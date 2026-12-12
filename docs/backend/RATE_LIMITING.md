# Rate limiting

In-memory (single API container, no Redis), implemented in `common/middleware/rate_limit.py`. Rules are `METHOD:path` → N requests per window; the default rules live in `RateLimitMiddleware._get_default_rules`. Per-IP rules key on the client IP below.

## Client IP

`common/client_ip.py::get_client_ip`:

- A socket peer **outside** `TRUSTED_PROXIES` is the client; `CF-Connecting-IP`, `X-Forwarded-For` and `X-Real-IP` are all ignored (the API port is published on all interfaces, so direct callers can forge them).
- For a **trusted** peer, in order: `CF-Connecting-IP` (set by Cloudflare), `X-Forwarded-For` (right-most entry that is not itself a trusted proxy; the client-controlled first entry is never used), `X-Real-IP`, then the peer.

`TRUSTED_PROXIES` (env, JSON list of IPs/CIDRs) defaults to loopback and the private/Docker ranges the tunnel connects from.

## Password logins

`POST /api/v1/auth/login` and `POST /oauth/authorize` share:

- A strict per-IP rule of 5 requests/min.
- A failure backoff (`common/login_throttle.py`): after 5 failed password attempts from one IP across both endpoints, that IP gets `429` + `Retry-After` — even with the correct password — for 30 s, doubling with each further failure up to 15 min. A successful login clears the counter; an IP idle for 1 h is forgotten.

Backoff is per IP, never per account: Cockpit has a single owner, so account lockout would let an attacker lock the owner out. The middleware does the blocking; the login endpoints record failures and successes.

## Magic links

The five endpoints under `/api/v1/authentication/sessions/magic-link/` get per-IP fixed-window rules: `request` 5/min, `preview`, `redeem` and `redeem-code` 10/min each. They have no failure backoff (`LoginThrottle` is for passwords); wrong codes are bounded per request instead (5, then the request is cancelled), and emails per address (3 per 15 minutes). See [`MAGIC_LINKS.md`](MAGIC_LINKS.md).
