"""Today's date, in one place so tests can control it."""

from datetime import date


def today() -> date:
    return date.today()
