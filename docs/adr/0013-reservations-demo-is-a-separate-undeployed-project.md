# The reservations demo is a separate, undeployed project

The reservations demo (`reservations-demo/`) is a local ticket reservation system built as a few services, to show service boundaries, asynchronous messaging and recovery from partial failure. It is a showcase, not a Cockpit feature.

## Location: its own top-level folder

It lives in the monorepo beside `cockpit-api/` and `cockpit-app/`, with its own Docker Compose file, its own dependencies and its own checks (`make check-reservations-demo`, the `Reservations Demo Checks` workflow). Its frontend is a small Vite app inside the folder, not an App of the Nx workspace.

- **Inside `cockpit-api/` or `cockpit-app/`**: rejected. The API is one modular monolith with its own Postgres and migrations; putting services there would blur the boundary the demo exists to show, and an Nx App would drag in the shared libs, Tailwind and the Apps' deploy pipeline.
- **A separate repository**: rejected. The maintainer wants one place for the work, the standards and the agents' workflow.

## Separate from Cockpit's login and Permissions

The gateway owns artificial users and signs its own short-lived demo login. Nothing uses Cockpit's Login App, its users or its Permissions, and nothing shares a database with Cockpit. The demo has no Tile. Artificial users have no passwords. This keeps the demo runnable on a machine with only Docker and means it can't reach, or leak, real data.

## Not deployed

The demo runs on a developer's machine only: no image is published, nothing runs on the Raspberry Pi, and no CI job deploys it. Visitors see it through the README (recording, screenshots, diagram). The Pi has 3.7 GiB of RAM and runs Cockpit; five more containers plus a broker would starve it, and a public demo would need real authentication.

## Consequences

- Its ports (frontend 4400, gateway 8400) are outside the ranges of Cockpit's local stack; Reservations and the databases publish none.
- `make check` runs its checks only when `reservations-demo/` changes, and the workflow only when its files change.
- The Cockpit coding standards for the Python backend apply where they fit; the demo has its own small `ruff.toml` and does not use Alembic, import-linter or the API's architecture tests.
