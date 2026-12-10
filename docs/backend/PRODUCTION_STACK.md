# Production Stack (Raspberry Pi)

> If you need info about prod containers or networking — read this file.

Deployed via `./deploy-api.sh`. No compose file used in prod — containers started with `docker run` directly.

| Container            | Port | Memory | Notes                                 |
| -------------------- | ---- | ------ | ------------------------------------- |
| `cockpit_api_prod`   | 8000 | 384m   | main API + MCP                        |
| `cockpit_db_prod`    | —    | 192m   | PostgreSQL 15, internal only          |
| `cockpit_redis_prod` | —    | 128m   | Redis 8 (JSON in core), internal only |
| `actual-http-api`    | 5007 | 256m   | Actual Budget HTTP wrapper            |

Memory is the container's `--memory` limit; see [deployment production stack](../deployment/PRODUCTION_STACK.md).
