import os

DATABASE_URL = os.environ["DATABASE_URL"]
RESERVATIONS_URL = os.environ["RESERVATIONS_URL"]
PAYMENTS_URL = os.environ["PAYMENTS_URL"]
# Signs the demo login. A fixed development value: the demo is local only and never deployed.
SESSION_SECRET = os.environ["SESSION_SECRET"]
SESSION_TTL_SECONDS = int(os.environ.get("SESSION_TTL_SECONDS", "3600"))
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:4400")
