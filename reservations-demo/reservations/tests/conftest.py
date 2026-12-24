import os

# The contract tests import the service's modules, which read their settings at import. Nothing connects.
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://unused:unused@localhost:5432/unused")
os.environ.setdefault("BROKER_URL", "amqp://unused:unused@localhost:5672/")
