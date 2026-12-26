# docs/deployment/

Repo-wide deployment mechanics. This is a pointer index only — content lives in each linked file.

- [`OVERVIEW.md`](OVERVIEW.md) — end-to-end deployment: pipelines, SSH mechanism, scripts, Docker networks, data persistence
- [`PRODUCTION_STACK.md`](PRODUCTION_STACK.md) — containers, ports, images, data volumes on Raspberry Pi
- [`OBSERVABILITY.md`](OBSERVABILITY.md) — Grafana, Loki and Alloy: container logs, files, local run, smoke test, the maintainer's manual steps
- [`CICD.md`](CICD.md) — pipelines quick-reference
- [`GITHUB_SECRETS.md`](GITHUB_SECRETS.md) — all required GitHub secrets by category, which live in the master-only `production` environment and which stay repo-level
