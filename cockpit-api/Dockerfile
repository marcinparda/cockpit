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

WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH"
ENTRYPOINT ["/app/entrypoint.sh"]

# ── dev ──────────────────────────────────────────────────────────────────────
FROM runtime AS dev
COPY --from=builder-dev /app/.venv /app/.venv
COPY . .
COPY --chmod=755 entrypoint.sh ./

# ── production (default target) ──────────────────────────────────────────────
FROM runtime AS production
COPY --from=builder-prod /app/.venv /app/.venv
COPY . .
COPY --chmod=755 entrypoint.sh ./
