# syntax=docker/dockerfile:1

# One Dockerfile, two runnable targets:
#   production (default, last stage) - main dependencies only; built by CI for the Pi
#   dev                              - main + dev dependencies; used by docker-compose.dev.yml

ARG PYTHON_IMAGE=python:3.12-slim

# ── Builder: Poetry + compilers, never shipped ───────────────────────────────
FROM ${PYTHON_IMAGE} AS builder-base

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
    curl \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

RUN curl -sSL https://install.python-poetry.org | POETRY_VERSION=2.3.4 python3 -

ENV POETRY_NO_INTERACTION=1 \
    POETRY_VIRTUALENVS_IN_PROJECT=1 \
    POETRY_VIRTUALENVS_CREATE=1 \
    POETRY_VIRTUALENVS_OPTIONS_NO_PIP=1 \
    POETRY_CACHE_DIR=/root/.cache/pypoetry \
    PATH="/root/.local/bin:$PATH"

WORKDIR /app

COPY pyproject.toml poetry.lock ./

FROM builder-base AS builder-prod
RUN --mount=type=cache,target=/root/.cache/pypoetry \
    poetry install --only main --no-root

FROM builder-base AS builder-dev
RUN --mount=type=cache,target=/root/.cache/pypoetry \
    poetry install --no-root

# ── Runtime base ─────────────────────────────────────────────────────────────
FROM ${PYTHON_IMAGE} AS runtime

# netcat: entrypoint.sh waits for the database with `nc -z`.
# No libpq: psycopg2-binary bundles its own, asyncpg needs none.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
    netcat-openbsd \
    && rm -rf /var/lib/apt/lists/*

# Non-root runtime user. UID/GID must match the owner of the Vault on the Pi
# (its login user, 1000, primary group 1003), so the Brain can write Notes there.
ARG APP_UID=1000
ARG APP_GID=1003
RUN groupadd --system --gid ${APP_GID} cockpit \
    && useradd --system --uid ${APP_UID} --gid ${APP_GID} --create-home --shell /usr/sbin/nologin cockpit

WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH"
ENTRYPOINT ["/app/entrypoint.sh"]

# /app and the venv stay root-owned (read-only to the app); only the Vault mount is written.

# ── dev ──────────────────────────────────────────────────────────────────────
FROM runtime AS dev
COPY --from=builder-dev /app/.venv /app/.venv
COPY . .
# /app is read-only to the app user: keep pytest's coverage and cache files in /tmp.
ENV COVERAGE_FILE=/tmp/.coverage \
    PYTEST_ADDOPTS="-o cache_dir=/tmp/.pytest_cache"
USER cockpit

# ── production (default target) ──────────────────────────────────────────────
FROM runtime AS production
COPY --from=builder-prod /app/.venv /app/.venv
COPY . .
USER cockpit
