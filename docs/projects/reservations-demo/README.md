# reservations-demo

A local ticket reservation system built as a few services (service boundaries, later asynchronous messaging and recovery from partial failure). A showcase: not deployed, no Tile, no Cockpit Permissions, no shared database. Why it is separate: [ADR 0013](../../adr/0013-reservations-demo-is-a-separate-undeployed-project.md). Parent spec: [#424](https://github.com/marcinparda/cockpit/issues/424).

Lives in `reservations-demo/` at the repo root. Needs only Docker to run.

## Run

`make demo-up` (from the repo root, or `docker compose up --build --wait` in `reservations-demo/`) builds and starts everything and returns when every health check passes. `make demo-down` stops it and deletes the data. Frontend: <http://localhost:4400>. Gateway: <http://localhost:8400> (`/docs` for the OpenAPI page).

## Services

| Service          | Stack                          | Reachable from the host | Owns                                         |
| ---------------- | ------------------------------ | ----------------------- | -------------------------------------------- |
| `frontend`       | React 19 + Vite, served by nginx | port 4400             | nothing; talks only to the gateway           |
| `gateway`        | FastAPI                        | port 8400               | artificial users, the demo login, routing    |
| `reservations` (2 instances) | FastAPI            | no                      | events, seats and reservations (3 seeded events, 18 seats each) |
| `gateway-db`, `reservations-db` | Postgres 15 | no                      | one per service; no service reads the other's |

Every service has a health check (`/health`; nginx answers `/`); the start command waits for them. Tables are created at startup and Reservations seeds itself when empty, so there are no migrations.

## Gateway API

Everything but the first three routes needs `Authorization: Bearer <token>`; otherwise (missing, tampered, expired, unknown user) it answers 401.

- `POST /api/v1/users` `{name}`, `GET /api/v1/users`: create and list artificial users.
- `POST /api/v1/sessions` `{user_id}`: the demo login. No password. The token is `<user id>.<expiry>.<HMAC-SHA256>` signed with `SESSION_SECRET` and lives `SESSION_TTL_SECONDS` (default 3600).
- `GET /api/v1/events`, `GET /api/v1/events/{id}/seats`: proxied to Reservations. A seat is `free`, `held` or `reserved`.
- `POST /api/v1/reservations` `{seat_id}`: hold a free seat for the logged-in user (the holder always comes from the token). 201 with the reservation (`status: held`, `hold_expires_at`, `seconds_left`), 409 when the seat is already taken, 404 for an unknown seat.
- `GET /api/v1/reservations`: the logged-in user's reservations only. Reservations has no route that reads or changes another user's.

## Holds

Holding flips the seat `free` to `held` with one conditional `UPDATE ... WHERE status = 'free'` in Postgres, so the row lock decides: of many simultaneous requests exactly one wins and the rest get 409, on any number of Reservations instances. Compose runs two (`deploy.replicas`); at startup they take a Postgres advisory lock so only one creates the tables and seeds. The hold lasts `HOLD_SECONDS` (default 300; set it in the environment of `make demo-up`). Releasing a seat when its hold expires and paying come in later tickets of [#424](https://github.com/marcinparda/cockpit/issues/424), so an expired hold still shows the seat as held.

## Frontend

The user list (create users, "Log in as …") and, after login, the events, the user's reservations with a countdown, and the seats of the chosen event, where a free seat has a Hold button. A seat taken a moment earlier shows a message and the refreshed seats. The session is in `localStorage`; any 401 clears it and returns to the user list with a message.

## Ports

Frontend 4400, gateway 8400. They don't collide with Cockpit's local stack (API 8000, Postgres, Redis, the Apps on 4200–4208 and 4302–4305).

## Checks and tests

`make check-reservations-demo` (run by `make check` when the folder changed, and by the `Reservations Demo Checks` workflow): ruff, mypy, `tsc`, then boots the stack and runs the pytest suite (the gateway's HTTP API against the running stack, the compose file's published ports and health checks) and the Playwright journeys `Log in as an artificial user` and `Hold a seat` (`frontend/e2e/`), then tears the stack down.
