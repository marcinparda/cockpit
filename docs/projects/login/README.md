# login

React 19 authentication gate. Part of the `cockpit-app` Nx monorepo (`apps/login/`).

- **Port**: 4202 (prod container `login`, image `ghcr.io/marcinparda/cockpit-login:latest`)
- **State**: `useState` — minimal local state
- **Role**: fronts cookie-based session login for the other apps. `POST /api/v1/authentication/sessions/login` on `cockpit-api` sets HttpOnly session + refresh cookies; other apps redirect here on 401 with `?redirect_uri=<original>`; after login (or when a session already exists) Login goes back to it. Allowed: absolute `https://parda.me` or `*.parda.me` URL (`http://localhost:<port>` in development), no userinfo; anything else falls back to the Dashboard (`resolveRedirectTarget` in `shared-utils`)
- **Magic link**: besides the password, the form offers **Login with email** (hidden when `GET /api/v1/authentication/sessions/magic-link/availability` says no), which swaps in a form with only the email and **Email me a sign-in link**. The emailed link opens `/magic-link?token=…`, which shows **Sign in as o…@… on this device** and only a click on **Sign in** uses the link up (so mail scanners that prefetch can't); a link that is expired, used or cancelled says so and offers **Return to login**. The **Check your email** state takes the 6-digit code instead. Both set the Session cookies like a password login and go to the `redirect_uri` the request stored (the API re-checks it against the same allow-list), else the Dashboard. Journeys: `apps/login-e2e` (Mocked E2E, no API stack needed). API side: [Magic links](../../backend/MAGIC_LINKS.md)
- **Deployment**: independent Docker container (pinned `nginx` Alpine, SPA fallback), `linux/arm64`

See [`docs/standards/frontend/architecture.md`](../../standards/frontend/architecture.md) for the full auth flow (`credentials: 'include'`, refresh-then-retry on 401).
