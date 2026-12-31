# reservations-demo

A local ticket reservation system built as a few services (service boundaries, asynchronous messaging through RabbitMQ and recovery from partial failure). A showcase: not deployed, no Tile, no Cockpit Permissions, no shared database. Why it is separate: [ADR 0013](../../adr/0013-reservations-demo-is-a-separate-undeployed-project.md). Parent spec: [#424](https://github.com/marcinparda/cockpit/issues/424).

Lives in `reservations-demo/` at the repo root. Needs only Docker to run.

## Run

`make demo-up` (from the repo root, or `docker compose up --build --wait` in `reservations-demo/`) builds and starts everything and returns when every health check passes. `make demo-down` stops it and deletes the data. Frontend: <http://localhost:4400>. Gateway: <http://localhost:8400> (`/docs` for the OpenAPI page).

`make demo-record` boots a fresh stack, plays the three scenarios (payment accepted, payment declined, hold expired) with Playwright (`frontend/record/`, config `frontend/record.config.ts`, not part of `make check`), writes `reservations-demo/media/recording.webm`, an animated `recording.gif` made with ffmpeg (a GIF is what GitHub shows inline in a README) and the screenshots `media/*.png` that the demo's README shows, and tears the stack down. Commit the new files after a UI change. The visitor-facing README is [`reservations-demo/README.md`](../../../reservations-demo/README.md): diagrams, decisions, when microservices are not worth it.

## Services

| Service          | Stack                          | Reachable from the host | Owns                                         |
| ---------------- | ------------------------------ | ----------------------- | -------------------------------------------- |
| `frontend`       | React 19 + Vite, served by nginx | port 4400             | nothing; talks only to the gateway           |
| `gateway`        | FastAPI                        | port 8400               | artificial users, the demo login, routing    |
| `reservations` (2 instances) | FastAPI            | no                      | events, seats and reservations (3 seeded events, 24 seats each) |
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
- `GET /api/v1/reservations`: the logged-in user's reservations only. Reservations has no route that reads or changes another user's. A reservation is `held`, `payment_pending`, `confirmed`, `failed` or `expired`; a failed reservation carries `failure_reason`.
- `POST /api/v1/reservations/{id}/payment` `{payment_method: "accepted_card" | "declined_card"}`: pay for the logged-in user's hold. 202 with the reservation (`payment_pending`, then `confirmed`, or `failed` with the reason for `declined_card`, a moment later), 404 for an unknown reservation or another user's, 409 when the hold has expired (the reservation is `expired`, or still `held` for the moment before the next expiry round). Asking again for a reservation already pending, confirmed or failed answers 202 and charges nothing more.
- `GET /api/v1/payments`: the logged-in user's payments only (`succeeded`, `declined` or `refunded`).

## Holds

Holding flips the seat `free` to `held` with one conditional `UPDATE ... WHERE status = 'free'` in Postgres, so the row lock decides: of many simultaneous requests exactly one wins and the rest get 409, on any number of Reservations instances. Compose runs two (`deploy.replicas`); at startup they take a Postgres advisory lock so only one creates the tables and seeds. The hold lasts `HOLD_SECONDS` (default 300; set it in the environment of `make demo-up`).

### Expiry and refunds

Every Reservations instance runs a loop (`expiry.py`, every second) that expires reservations that are `held` or `payment_pending` and whose `hold_expires_at` has passed, and frees their seats, in one transaction. The conditional `UPDATE ... WHERE status IN (...)` locks the row, so with two instances each hold expires once: the instance that loses re-reads the row and skips it. Holds that ran out while Reservations was stopped are due at the first round after it starts. An expired reservation can't be paid (409).

A payment that Payments accepts after its reservation expired must not confirm it. Reservations handles `payment.succeeded` with a conditional update on `payment_pending`; when that matches nothing and the reservation is `expired`, it stores a `payment.refund_requested` event in the same transaction. Payments consumes it from `payments.refund-requests` and changes the payment from `succeeded` to `refunded` (once: a recorded message id and the conditional update). Confirming and expiring lock the same reservation row, so when payment and expiry coincide the result is either `confirmed`, or `expired` with a refunded payment, never both.

## Payments and events

Paying is asynchronous. Reservations flips the reservation to `payment_pending` and stores a `payment.requested` event **in the same transaction** (the transactional outbox, table `outbox`). A relay in every Reservations and Payments instance publishes unpublished rows to the topic exchange `reservations-demo.events` with publisher confirms and marks them published only after the broker confirmed, so an event stored while RabbitMQ is down goes out once it is back. Delivery is at least once. Payments consumes it from the durable queue `payments.payment-requests`, "charges" through the fake provider (`accepted_card` is always accepted, `declined_card` never) and stores the payment and a `payment.succeeded` or `payment.failed` event in one transaction. Reservations consumes `payment.succeeded` from `reservations.payment-events` and confirms the reservation and its seat; it consumes `payment.failed` from `reservations.payment-failures`, marks the reservation `failed` with the reason and frees the seat so anyone can hold it.

Consumers are idempotent: each records the message id in `processed_messages` in the transaction that handles it and ignores a message it has seen. Payments also keeps one payment per reservation (a unique key), and Reservations only confirms or fails a reservation that waits for its payment, so a repeated request or message charges once, confirms once, and a repeated decline never frees a seat another user holds by then. A message no contract describes (unknown type or version) is dropped and logged. A refund is only a status change at the fake provider.

### Retries and the dead-letter queue

A message whose handling raises is not put back at the head of its queue. The consumer publishes a copy to the work queue's `<queue>.retry.<n>` queue for this retry (one per retry, no consumer; its `x-message-ttl` is the delay, after which the message expires back into the work queue through the default exchange) and acknowledges the original, so the others flow on. The delay doubles each try: `RETRY_BASE_DELAY_SECONDS` (default 1), then twice that, and so on, for `MAX_RETRIES` retries (default 3; both are environment variables of Reservations and Payments in `docker-compose.yml`). The message carries `x-retries` and `x-error` headers. After the last retry it is published to `<queue>.dlq` (durable, e.g. `payments.payment-requests.dlq`) and stays there. A message no contract describes (its envelope, type, version or data) cannot succeed on a retry, so it is published to `<queue>.dlq` at once, with its `x-error`, in both services; other messages are handled meanwhile. Every retry has its own queue and TTL, so no message waits behind a longer wait.

List the dead-lettered messages with `make demo-dlq` (queue, message id, type, request id, tries, last error; `No dead-lettered messages` when empty) without taking them off the queue (each is looked at one at a time and put back at the end, so they stay available to others and memory does not grow with the queue), and send them back to their work queues, with a fresh retry count, with `make demo-dlq-requeue`: all of them, or only one with `make demo-dlq-requeue ID=<message id>` (an unknown id sends nothing back and exits with an error). Both run `python -m app.dlq list|requeue` inside a Reservations and a Payments container (`docker compose exec <service> python -m app.dlq ...`), which read their own service's queues. Fix the cause first (for example a stopped database); a message that fails again goes round the retries and back to the dead-letter queue.

Recovery from a stopped service needs no extra mechanism: events are stored in the outbox, queues are durable and consumers are idempotent. With Payments stopped after the user paid, the `payment.requested` message waits in its queue and the user is charged once Payments is back; with Reservations stopped before it handles `payment.succeeded`, the message waits in `reservations.payment-events` and the reservation is confirmed after it starts.

### Request identifier and logs

The gateway gives every request an identifier (a UUID without dashes; a client-sent `X-Request-ID` is ignored, so nobody picks what lands in the logs), returns it in the `X-Request-ID` response header (also on 401 and 502, exposed to browsers through CORS) and forwards it in the same header to Reservations and Payments. An event stored while a request is handled carries it as `request_id` in its envelope (column `outbox.request_id`; `null` when no request caused it), and a consumer handles each message under the id it carries, so the `payment.succeeded` that Payments publishes keeps it too. Every service writes one JSON object per line to stdout (`logs.py`, the same file in the three services): `time`, `level`, `service`, `logger`, `message`, `request_id` and extra fields. The request line holds method, route template, status and duration only; each handled message logs its type and queue. Follow one reservation with `docker compose logs | grep <request id>`. Whatever slips into a message, `Bearer ...` values and demo login tokens are masked, and the request line never includes a header, body or query value, so logs hold no login tokens. Uvicorn's own access log is off because it writes the raw URL.

The two services share no code and no database. `messaging.py` is deliberately the same file in both.

### Event contracts

`reservations-demo/contracts/` holds one golden example per contract and version (`payment.requested.v1.json`, `payment.succeeded.v1.json`, `payment.failed.v1.json`, `payment.refund_requested.v1.json`), each an envelope (`message_id`, `type`, `version`, `occurred_at`, `data`, `request_id`). The publishing service tests that the event its code builds equals the example; the consuming service tests that its parser reads it and refuses another version. A field renamed on one side only, or a version changed, fails a test. A breaking change adds a `v2` file next to `v1`.

## Frontend

The user list (create users, "Log in as …") and, after login, the events, the user's reservations with a countdown, and the seats of the chosen event, where a free seat has a Hold button. A held reservation has a Pay button and a "Pay with a declined card" button; a declined payment shows the reservation as failed with the reason and the seat `free` again; after paying, the list polls every second until the reservation is `confirmed` (the seat shows `reserved`), with no reload. An expired reservation shows as expired ("the hold expired, the seat is free again"), and with a refunded payment as "the hold expired, your payment was refunded"; the page polls while a hold is running, a payment is pending or a refund is on its way, so it updates without a reload. A hold that can't be paid shows the reason. A seat taken a moment earlier shows a message and the refreshed seats. The session is in `localStorage`; any 401 clears it and returns to the user list with a message.

Tables are created with `create_all`, which never alters an existing one: after pulling a change that adds a column (such as `reservations.failure_reason` or `outbox.request_id`), run `make demo-down` (or `docker compose down --volumes`) before `make demo-up` to start from fresh volumes.

## Ports

Frontend 4400, gateway 8400. RabbitMQ publishes none (its management UI is off). They don't collide with Cockpit's local stack (API 8000, Postgres, Redis, the Apps on 4200–4208 and 4302–4305).

## Checks and tests

`make check-reservations-demo` (run by `make check` when the folder changed, and by the `Reservations Demo Checks` workflow): ruff, mypy, `tsc`, runs the event contract tests of Reservations and Payments (no stack needed), then boots the stack and runs the pytest suite (the gateway's HTTP API against the running stack, including stopping RabbitMQ, Payments, Reservations or a database, dead-lettering a message and sending it back, reading the request id and the absence of tokens in the logs, and delivering a message twice; the compose file's published ports, health checks and databases) and the Playwright journeys `Log in as an artificial user`, `Hold a seat`, `Pay for a seat`, `Payment declined` and `Hold expires` (`frontend/e2e/`), then tears the stack down. The expiry cases set `hold_expires_at` in the Reservations database (a few seconds ahead, or in the past) instead of waiting for `HOLD_SECONDS`; the real expiry loop does the rest. They also stop and start Reservations and Payments.
