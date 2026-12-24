import os

DATABASE_URL = os.environ["DATABASE_URL"]
BROKER_URL = os.environ["BROKER_URL"]
# How long a held seat stays held, in seconds.
HOLD_SECONDS = int(os.environ.get("HOLD_SECONDS", "300"))
# What a seat costs: a fixed demo price.
SEAT_PRICE_CENTS = 2500
CURRENCY = "PLN"
