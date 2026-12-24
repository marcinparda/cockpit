import os

DATABASE_URL = os.environ["DATABASE_URL"]
# How long a held seat stays held, in seconds.
HOLD_SECONDS = int(os.environ.get("HOLD_SECONDS", "300"))
