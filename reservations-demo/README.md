# Reservations demo

A small ticket reservation system built as a few services, to show how they are cut, how they talk and how they recover when something fails. Create artificial users, log in as any of them, hold a seat, pay for it with an accepted or a declined card, or let the hold run out.

> **This is a demo.** It runs locally, is not deployed and simplifies a lot: see [What is simplified](#what-is-simplified).

## See it

![Recording of the three scenarios: payment accepted, payment declined, hold expired](media/recording.gif)

About 15 seconds, no sound: payment accepted, payment declined, hold expired. The same recording as a [WebM video](media/recording.webm).

| Events and the user's reservations | A seat held for the user |
| --- | --- |
| ![The events after login](media/1-events.png) | ![A held seat](media/2-seat-held.png) |
| **Payment accepted: the seat is reserved** | **Payment declined: the seat is free again** |
| ![A confirmed reservation](media/3-payment-accepted.png) | ![A failed reservation](media/4-payment-declined.png) |

![A hold that expired and its seat free again](media/5-hold-expired.png)

## Run it

```bash
make demo-up        # from the repo root; needs only Docker
```

Frontend: <http://localhost:4400>. Gateway: <http://localhost:8400> (`/docs` for the OpenAPI page). `make demo-down` stops it and deletes the data.

```bash
make demo-record    # boots a fresh stack, plays the three scenarios, writes media/, tears the stack down
make demo-logs      # follow the logs of every service
make demo-dlq       # list dead-lettered messages (they stay on the queue)
make demo-dlq-requeue [ID=<message id>]   # send all of them back, or only the one with that id
make check-reservations-demo   # lint, typecheck, API and journey tests against a booted stack
```

`make demo-record` needs Docker, Node and ffmpeg, and writes `media/recording.webm`, `media/recording.gif` and `media/*.png` (the files shown above). Run it again after a UI change and commit the new files.

## How it is built

```mermaid
flowchart LR
  user([Browser]) --> frontend[frontend<br/>React, nginx]
  frontend -->|HTTP| gateway[gateway<br/>FastAPI]
  gateway --> gatewaydb[(gateway-db)]
  gateway -->|HTTP| reservations["reservations<br/>2 instances"]
  gateway -->|HTTP| payments[payments]
  reservations --> reservationsdb[(reservations-db)]
  payments --> paymentsdb[(payments-db)]
  reservations <-->|events| broker{{RabbitMQ}}
  payments <-->|events| broker
```

Only the frontend (4400) and the gateway (8400) are reachable from the host. Every service has its own Postgres; no service reads another's database. Reservations and Payments talk only through RabbitMQ events, described by golden files in `contracts/`.

### The payment saga

Paying is a saga: a chain of local transactions, each followed by an event, with a compensating step for each failure.

```mermaid
sequenceDiagram
  actor U as User
  participant G as Gateway
  participant R as Reservations
  participant B as RabbitMQ
  participant P as Payments
  U->>G: hold a seat
  G->>R: hold (conditional UPDATE)
  R-->>U: held, until hold_expires_at
  U->>G: pay
  G->>R: pay
  R->>R: payment_pending + outbox row (one transaction)
  R->>B: payment.requested
  B->>P: payment.requested
  P->>P: charge, store payment + outbox row
  alt accepted
    P->>B: payment.succeeded
    B->>R: payment.succeeded
    R->>R: confirmed, seat reserved
  else declined
    P->>B: payment.failed
    B->>R: payment.failed
    R->>R: failed, seat free again
  end
```

The hold can also run out, and a handler can keep failing:

```mermaid
flowchart TD
  held[held] -->|paid| pending[payment_pending]
  held -->|HOLD_SECONDS pass| expired[expired, seat free]
  pending -->|payment.succeeded| confirmed[confirmed, seat reserved]
  pending -->|payment.failed| failed[failed, seat free]
  pending -->|hold passes before the answer| expired
  expired -->|late payment.succeeded| refund[payment.refund_requested]
  refund --> refunded[payment refunded]
  msg[a handler raises] --> retry1[retry queue 1s] --> retry2[retry queue 2s] --> retry3[retry queue 4s] --> dlq[dead-letter queue<br/>make demo-dlq-requeue]
  unknown[a message no contract describes] --> dlq
```

## Decisions and their trade-offs

**Service boundaries.** The gateway owns users and login, Reservations owns events, seats and reservations, Payments owns payments. Each boundary follows data that changes together: a seat and its reservation must change in one transaction, so they live in one service. The price: showing "my reservations with their payments" is two calls, not a join, and every cross-service rule becomes an event.

**A database per service.** No service can read or lock another's tables, so a service can be changed, restarted or broken alone. The price: no cross-service transaction and no foreign keys across the line; consistency between services is eventual and must be designed (the points below).

**Outbox.** A service that changes its data and then publishes to the broker can crash in between and lose the event, or publish and then fail to commit. Instead the event is stored in an `outbox` table in the same transaction as the change, and a relay publishes unpublished rows with publisher confirms. The price: delivery is at least once (a relay can publish, crash before marking, and publish again), a small delay, and a relay to run.

**Idempotent consumers.** Because delivery is at least once, every consumer records the message id in `processed_messages` in the transaction that handles it and ignores a message it has seen. Business rules back it up: one payment per reservation, and a reservation only moves out of the state that waits for the payment. The price: a table and a check per consumer, and care to make each handler safe to repeat.

**Saga, not a distributed transaction.** Holding, paying and confirming are separate local transactions linked by events, with compensations: a declined payment frees the seat, a late payment on an expired hold is refunded. The price: the system is briefly in between states (`payment_pending`), the UI must show them, and each failure path needs its own step and test.

**Simultaneous holds.** Holding is one `UPDATE seats SET status = 'held' WHERE id = ... AND status = 'free'`. Postgres locks the row, so of many requests exactly one updates it and the rest get 409, on any number of Reservations instances (Compose runs two). The price: the database is the point of agreement, so Reservations scales with its database, not beyond it. Holds expire in a loop that uses the same kind of conditional update.

**Retries and a dead-letter queue.** A failing message is republished to retry queues whose TTL doubles each try, so it never blocks the queue; after the last retry it stays in a dead-letter queue for a person to inspect and send back. A message no contract describes (unknown envelope, type, version or data) cannot succeed on a retry, so it goes to the dead-letter queue at once, with its error, instead of being lost. Listing the queue never drains it: each message is looked at one at a time and put back at the end, so they stay available to others; `requeue` takes an optional message id and sends back only that message, and an unknown id sends nothing and fails. The price: messages can be reordered by retries, so handlers must not depend on order.

**One request identifier.** The gateway creates an id per request, passes it to services and puts it in every event, so `docker compose logs | grep <id>` follows one reservation across services. The price: every service must carry the id through its handlers and messages.

## When microservices are not worth it

This system has a few thousand lines and one team. As a single application with one database it would have no outbox, no saga, no idempotency tables and no retry queues: a hold and a payment would be one transaction. Services pay off when teams must deploy independently, when parts scale or fail differently, or when a boundary needs its own data and release rhythm. Without those, every service adds a network call that can fail, an eventually consistent seam and an operational cost, for little gain. This demo exists to show those costs honestly, not to say that they are the right choice here.

What would change that, and what would be added then:

- **Kubernetes** when there are many services and several hosts, and scheduling, rolling updates and self-healing across them matter. Compose on one machine is enough for four services.
- **Kafka** instead of RabbitMQ when events must be kept and replayed, read by many independent consumers, or arrive in volumes a queue broker does not handle. Here messages are work items consumed once.
- **A service mesh** when many services need uniform mutual TLS, retries and tracing that no library should repeat in each. Here a few HTTP calls and one shared logging file are simpler.
- **More services** (notifications, seat maps, pricing) when a part gets its own team, data or scaling need. Each one would own its database and talk through events, as the two do now.

## What is simplified

- **Not deployed.** It runs locally on Docker Compose, with fixed development secrets and no TLS. It needs no hosting, and nothing in it is safe to expose. Why it is separate from Cockpit: [ADR 0013](../docs/adr/0013-reservations-demo-is-a-separate-undeployed-project.md).
- **Demo login.** Pick an artificial user, with no password. The token is a signed `<user id>.<expiry>.<HMAC>` string, not a real identity system.
- **Fake payments.** `accepted_card` is always accepted, `declined_card` never; a refund is a status change.
- **No migrations.** Tables are created at startup and Reservations seeds three events when empty. After a schema change run `make demo-down` first.
- **One broker, one database server per service, no backups, no metrics or tracing**, only structured logs.
- **A plain frontend**, with no styling, to keep attention on the behaviour.

## More

Details, the Gateway API, events, retries, logs and checks: [`docs/projects/reservations-demo/README.md`](../docs/projects/reservations-demo/README.md).
