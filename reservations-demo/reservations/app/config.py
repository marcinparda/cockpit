import os

DATABASE_URL = os.environ["DATABASE_URL"]
BROKER_URL = os.environ["BROKER_URL"]
# How long a held seat stays held, in seconds.
HOLD_SECONDS = int(os.environ.get("HOLD_SECONDS", "300"))
# What a seat costs: a fixed demo price.
SEAT_PRICE_CENTS = 2500
CURRENCY = "PLN"
# A failing message is retried this many times (after its first try), waiting RETRY_BASE_DELAY_SECONDS, then
# twice that, and so on, before it lands in the dead-letter queue.
MAX_RETRIES = int(os.environ.get("MAX_RETRIES", "3"))
RETRY_BASE_DELAY_SECONDS = float(os.environ.get("RETRY_BASE_DELAY_SECONDS", "1"))
