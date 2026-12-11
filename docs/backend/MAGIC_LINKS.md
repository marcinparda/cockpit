# Magic links

An alternative to the password in the Login App (`services/authentication/magic_links/`, endpoints under `/api/v1/authentication/sessions/magic-link/`). Glossary: **Magic link** in `CONTEXT.md`.

| Endpoint           | Purpose                                                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET availability` | `{available}`: true when `SMTP_HOST` is set, or outside production (the email is logged). Login hides its button when false      |
| `POST request`     | `{email, redirect_uri?}`. Same answer for every email (`{detail, request_id}`); 503 when unavailable. Emails only an active User |
| `POST preview`     | `{token}` → `{email_hint}` without using the link up; 410 with a reason when it can't be used                                    |
| `POST redeem`      | `{token}`: sets the Session cookies like `/login`, uses the request up, returns the stored `redirect_uri`                        |
| `POST redeem-code` | `{request_id, code}`: same, for the 6-digit code; the 5th wrong code cancels the request                                         |

- A request holds a link token and a 6-digit code, both stored as SHA-256 hashes (`magic_link_requests`). They expire after 15 minutes, work once (using one uses up the other), and a newer request for the same User cancels the older. Expired rows go with the token cleanup.
- Failures answer 410 (`link_expired`, `link_used`, `link_cancelled`, `link_invalid`) or 400 (`code_wrong`) in `detail`.
- Limits: per-IP rate limits on every endpoint (`RateLimitMiddleware`), and at most 3 emails per address per 15 minutes (past it the answer stays the same and nothing is sent). Neither touches the password login.
- `redirect_uri` is stored only if it passes the same allow-list as the Login App's `resolveRedirectTarget` (production: https on `parda.me`/`*.parda.me`; otherwise http on `localhost`).
- Mail goes through the `Mailer` seam (`common/mailer.py`): `SmtpMailer` (plain SMTP, STARTTLS when offered) when `SMTP_HOST` is set, `LogMailer` (writes the email to the API log) in development without it, nothing in production without it; tests use `FakeMailer`.
- Settings (all default empty except the port): `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` (e.g. `login@parda.me`), and `LOGIN_APP_URL` for the emailed link (empty: `https://login.parda.me` in production, else `http://localhost:4202`). Listed in `cockpit-api/.env.template`. Production deploy secrets for them are a separate human follow-up.
