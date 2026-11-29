## Container and Deployment Standards

### Multi-Stage Docker Build for Python API
One `cockpit-api/Dockerfile`, no separate dev Dockerfile. Builder stages install pinned Poetry + deps from the committed `poetry.lock` (never `poetry lock` at build time) behind a BuildKit cache mount; slim runtime stages copy only the venv and app code. Two targets: `production` (default, last stage, `poetry install --only main`, built by CI) and `dev` (all groups, used by `docker-compose.dev.yml`). The runtime stage installs only what the entrypoint needs (`netcat-openbsd`); `psycopg2-binary` bundles its own libpq. Source: `cockpit-api/Dockerfile`.

### `.dockerignore` Keeps Non-Runtime Files Out
The API context excludes tests, caches, local data dirs (`postgres-data`, `backups`), Docker/compose files and docs. The `cockpit-app` context is an allowlist: only `dist/apps`, Storybook output and nginx configs, since the images copy nothing else. Source: `cockpit-api/.dockerignore`, `cockpit-app/.dockerignore`.

### Pin Base Image Versions
Images we build or run (`FROM`, compose `image:`, `docker run` in `deployment-scripts/`) use a pinned minor tag, never `:latest` or a bare major/variant tag: `python:3.12-slim`, `nginx:1.30-alpine`, `postgres:15.20-alpine`, `redis:8.12-alpine`. Bump them deliberately. Out of this rule for now: third-party services started by `deploy-extras.sh` (`deploy-vikunja.sh`, `deploy-actual.sh`, `deploy-actual-server.sh`, `deploy-litellm.sh`) and dev-only tooling (`pgadmin` in `docker-compose.dev.yml`). Source: `cockpit-api/Dockerfile`, `deployment-scripts/deploy-api.sh`.

### Redis Is Plain `redis` (JSON in Core)
The API uses only RedisJSON (`client.json()`), which Redis 8 ships in core, so run the official `redis` Alpine image, not `redis/redis-stack-server`. Data dir is `/data`. Source: `deployment-scripts/deploy-api.sh`.

### Nginx Alpine for Frontend Apps
Frontend Docker images use the pinned `nginx` Alpine base (`nginx:1.30-alpine`) serving static build output. Source: `cockpit-app/apps/cockpit/Dockerfile`.

### `linux/arm64` Docker Target
All Docker images must target `linux/arm64` for deployment on Raspberry Pi. Source: `docs/standards/frontend/architecture.md`.

### Independent Container Per App
Each frontend app and the API deploy as separate Docker containers. In prod they run via plain `docker run` from `deployment-scripts/` (no compose); compose files are for local dev. Source: `docs/deployment/PRODUCTION_STACK.md`.

### SPA Nginx `try_files` Fallback
Frontend nginx config must include `try_files $uri $uri/ /index.html` for SPA client-side routing. Source: `docs/standards/frontend/architecture.md`.

### `nx affected` for CI Builds
CI uses `nx affected` to detect changed apps and only rebuild those. Source: `docs/standards/frontend/architecture.md`.
