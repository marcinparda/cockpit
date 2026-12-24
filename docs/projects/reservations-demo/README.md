# reservations-demo

A local ticket reservation system built as a few services (service boundaries, asynchronous messaging through RabbitMQ and recovery from partial failure). A showcase: not deployed, no Tile, no Cockpit Permissions, no shared database. Why it is separate: [ADR 0013](../../adr/0013-reservations-demo-is-a-separate-undeployed-project.md). Parent spec: [#424](https://github.com/marcinparda/cockpit/issues/424).

Lives in `reservations-demo/` at the repo root. Needs only Docker to run.

## Run

`make demo-up` (from the repo root, or `docker compose up --build --wait` in `reservations-demo/`) builds and starts everything and returns when every health check passes. `make demo-down` stops it and deletes the data. Frontend: <http://localhost:4400>. Gateway: <http://localhost:8400> (`/docs` for the OpenAPI page).

## Services

| Service          | Stack                          | Reachable from the host | Owns                                         |
| ---------------- | ------------------------------ | ----------------------- | -------------------------------------------- |
| `frontend`       | React 19 + Vite, served by nginx | port 4400             | nothing; talks only to the gateway           |
| `gateway`        | FastAPI                        | port 8400               | artificial users, the demo login, routing    |
| `reservations` (2 instances) | FastAPI            | no                      | events, seats and reservations (3 seeded events, 18 seats each) |
| `payments`       | FastAPI                        | no                      | payments, against a fake payment provider    |
| `rabbitmq`       | RabbitMQ 4.1                   | no                      | the events between Reservations and Payments |
| `gateway-db`, `reservations-db`, `payments-db` | Postgres 15 | no | one per service; no service reads another's |

Every service has a health check (`/health`; nginx answers `/`); the start command waits for them. Tables are created at startup and Reservations seeds itself when empty, so there are no migrations.

## Gateway API

Everything but the first three routes needs `Authorization: Bearer <token>`; otherwise (missing, tampered, expired, unknown user) it answers 401.

- `POST /api/v1/users` `{name}`, `GET /api/v1/users`: create and list artificial users.
- `POST /api/v1/sessions` `{user_id}`: the demo login. No password. The token is `<user id>.<expiry>.<HMAC-SHA256>` signed with `SESSION_SECRET` and lives `SESSION_TTL_SECONDS` (default 3600).
- `GET /api/v1/events`, `GET /api/v1/events/{id}/seats`: proxied to Reservations. A seat is `free`, `held` or `reserved`.
- `POST /api/v1/reservations` `{seat_id}`: hold a free seat for the logged-in user (the holder always comes from the token). 201 with the reservation (`status: held`, `hold_expires_at`, `seconds_left`), 409 when the seat is already taken, 404 for an unknown seat.
- `GET /api/v1/reservations`: the logged-in user's reservations only. Reservations has no route that reads or changes another user's. A reservation is `held`, `payment_pending`, `confirmed` or `failed`; a failed reservation carries `failure_reason`.
- `POST /api/v1/reservations/{id}/payment` `{payment_method: "accepted_card" | "declined_card"}`: pay for the logged-in user's hold. 202 with the reservation (`payment_pending`, then `confirmed`, or `failed` with the reason for `declined_card`, a moment later), 404 for an unknown reservation or another user's, 409 when the hold has expired. Asking again for a reservation already pending, confirmed or failed answers 202 and charges nothing more.
- `GET /api/v1/payments`: the logged-in user's payments only.

## Holds

Holding flips the seat `free` to `held` with one conditional `UPDATE ... WHERE status = 'free'` in Postgres, so the row lock decides: of many simultaneous requests exactly one wins and the rest get 409, on any number of Reservations instances. Compose runs two (`deploy.replicas`); at startup they take a Postgres advisory lock so only one creates the tables and seeds. The hold lasts `HOLD_SECONDS` (default 300; set it in the environment of `make demo-up`). Releasing a seat when its hold expires comes in a later ticket of [#424](https://github.com/marcinparda/cockpit/issues/424), so an expired hold still shows the seat as held; it can't be paid, though.

## Payments and events

Paying is asynchronous. Reservations flips the reservation to `payment_pending` and stores a `payment.requested` event **in the same transaction** (the transactional outbox, table `outbox`). A relay in every Reservations and Payments instance publishes unpublished rows to the topic exchange `reservations-demo.events` with publisher confirms and marks them published only after the broker confirmed, so an event stored while RabbitMQ is down goes out once it is back. Delivery is at least once. Payments consumes it from the durable queue `payments.payment-requests`, "charges" through the fake provider (`accepted_card` is always accepted, `declined_card` never) and stores the payment and a `payment.succeeded` or `payment.failed` event in one transaction. Reservations consumes `payment.succeeded` from `reservations.payment-events` and confirms the reservation and its seat; it consumes `payment.failed` from `reservations.payment-failures`, marks the reservation `failed` with the reason and frees the seat so anyone can hold it.

Consumers are idempotent: each records the message id in `processed_messages` in the transaction that handles it and ignores a message it has seen. Payments also keeps one payment per reservation (a unique key), and Reservations only confirms or fails a reservation that waits for its payment, so a repeated request or message charges once, confirms once, and a repeated decline never frees a seat another user holds by then. A message no contract describes (unknown type or version) is dropped and logged; retries with a dead-letter queue, hold expiry and refunds are not built yet.

The two services share no code and no database. `messaging.py` is deliberately the same file in both.

### Event contracts

`reservations-demo/contracts/` holds one golden example per contract and version (`payment.requested.v1.json`, `payment.succeeded.v1.json`, `payment.failed.v1.json`), each an envelope (`message_id`, `type`, `version`, `occurred_at`, `data`). The publishing service tests that the event its code builds equals the example; the consuming service tests that its parser reads it and refuses another version. A field renamed on one side only, or a version changed, fails a test. A breaking change adds a `v2` file next to `v1`.

## Frontend

The user list (create users, "Log in as …") and, after login, the events, the user's reservations with a countdown, and the seats of the chosen event, where a free seat has a Hold button. A held reservation has a Pay button and a "Pay with a declined card" button; a declined payment shows the reservation as failed with the reason and the seat `free` again; after paying, the list polls every second until the reservation is `confirmed` (the seat shows `reserved`), with no reload. A hold that can't be paid shows the reason. A seat taken a moment earlier shows a message and the refreshed seats. The session is in `localStorage`; any 401 clears it and returns to the user list with a message.

Tables are created with `create_all`, which never alters an existing one: after pulling a change that adds a column (such as `reservations.failure_reason`), run `make demo-down` (or `docker compose down --volumes`) before `make demo-up` to start from fresh volumes.

## Ports

Frontend 4400, gateway 8400. RabbitMQ publishes none (its management UI is off). They don't collide with Cockpit's local stack (API 8000, Postgres, Redis, the Apps on 4200–4208 and 4302–4305).

## Checks and tests

`make check-reservations-demo` (run by `make check` when the folder changed, and by the `Reservations Demo Checks` workflow): ruff, mypy, `tsc`, runs the event contract tests of Reservations and Payments (no stack needed), then boots the stack and runs the pytest suite (the gateway's HTTP API against the running stack, including stopping RabbitMQ and delivering a message twice; the compose file's published ports, health checks and databases) and the Playwright journeys `Log in as an artificial user`, `Hold a seat` and `Pay for a seat` and `Payment declined` (`frontend/e2e/`), then tears the stack down. The expired-hold cases set `hold_expires_at` in the Reservations database, because holds don't expire yet.
