# Reservations demo

A local ticket reservation system built as a few services. Create artificial users, log in as any of them, and see events with the state of each seat.

```bash
make demo-up      # from the repo root; needs only Docker
```

Frontend: <http://localhost:4400>. Gateway: <http://localhost:8400>. `make demo-down` stops it and deletes the data.

Details, API and checks: [`docs/projects/reservations-demo/README.md`](../docs/projects/reservations-demo/README.md). Why it is separate and not deployed: [ADR 0013](../docs/adr/0013-reservations-demo-is-a-separate-undeployed-project.md).
