# Production Stack (Raspberry Pi)

Deployed via SSH through Cloudflare Tunnel. No docker-compose in prod — raw `docker run`.

| Container            | Port | Memory | Source                                          |
| -------------------- | ---- | ------ | ----------------------------------------------- |
| `cockpit_api_prod`   | 8000 | 384m   | `ghcr.io/marcinparda/cockpit:latest`            |
| `cockpit_db_prod`    | —    | 192m   | PostgreSQL 15 (internal)                        |
| `cockpit_redis_prod` | —    | 128m   | Redis 8, JSON in core (internal)                |
| `actual`             | 5006 | 256m   | `actualbudget/actual-server:latest`             |
| `actual-http-api`    | 5007 | 256m   | Actual Budget HTTP wrapper                      |
| `login`              | 4202 | 32m    | `ghcr.io/marcinparda/cockpit-login:latest`      |
| `cockpit`            | 4203 | 32m    | `ghcr.io/marcinparda/cockpit-cockpit:latest`    |
| `cv`                 | 4204 | 32m    | `ghcr.io/marcinparda/cockpit-cv:latest`         |
| `store`              | 4205 | 32m    | `ghcr.io/marcinparda/cockpit-store:latest`      |
| `habits`             | 4208 | 32m    | `ghcr.io/marcinparda/cockpit-habits:latest`     |
| `meeple`             | 4209 | 32m    | `ghcr.io/marcinparda/cockpit-meeple:latest`     |
| `year-goals`         | 4210 | 32m    | `ghcr.io/marcinparda/cockpit-year-goals:latest` |
| `parda-me`           | 4200 | 32m    | `ghcr.io/marcinparda/cockpit-parda-me:latest`   |
| `storybook`          | 4207 | 32m    | `ghcr.io/marcinparda/cockpit-storybook:latest`  |
| `vikunja`            | 3456 | 64m    | `vikunja/vikunja:latest`                        |
| `vikunja-db`         | —    | 256m   | MariaDB 10 (internal, `vikunja_default` net)    |
| `grafana`            | 3000 | 256m   | `grafana/grafana:11.4.0` (localhost only)       |
| `loki`               | —    | 256m   | `grafana/loki:3.3.2` (internal)                 |
| `prometheus`         | —    | 384m   | `prom/prometheus:v3.1.0` (internal)             |
| `tempo`              | —    | 384m   | `grafana/tempo:2.6.1` (internal)                |
| `alloy`              | —    | 256m   | `grafana/alloy:v1.5.1` (internal)               |
| `faro-gate`          | 12347 | 32m   | `nginx:1.30-alpine` (localhost only, the Apps' error reports) |

Memory is a hard `--memory` limit set in the deploy scripts, about 2× usage measured in Nov 2026 (frontends share `FRONTEND_MEMORY` in `deploy-apps.sh`, also used by the rollback run). Limits only apply when memory cgroups are on: `cgroup_enable=memory cgroup_memory=1` in `/boot/firmware/cmdline.txt`. Without them Docker warns `No memory limit support` and runs the container uncapped. Check: `docker inspect --format '{{.Name}} {{.HostConfig.Memory}}' $(docker ps -q)`. If a container nears its cap or its `RestartCount` climbs, raise its limit and redeploy.

Data volumes: `~/vikunja/db` (MariaDB), `~/vikunja/files` (attachments); Docker volumes `observability_grafana_data`, `observability_loki_data` (14 days of logs), `observability_prometheus_data` (30 days of metrics), `observability_tempo_data` (14 days of traces) and `observability_alloy_data`. Grafana, Loki, Prometheus, Tempo, Alloy and the Faro gate: [observability](OBSERVABILITY.md).
