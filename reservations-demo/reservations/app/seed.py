from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import Event, Seat

EVENTS = [
    ("Jazz at the Old Harbour", "Harbour Hall"),
    ("Midsummer Symphony", "Grand Concert Hall"),
    ("Indie Night", "The Cellar"),
]
ROWS = "ABC"
SEATS_PER_ROW = 8


async def seed(session: AsyncSession) -> None:
    """Three events with 24 seats each, a few of them already held or reserved. Runs on an empty database only."""
    if await session.scalar(select(func.count()).select_from(Event)):
        return
    today = datetime.now(UTC).replace(hour=19, minute=0, second=0, microsecond=0)
    for index, (name, venue) in enumerate(EVENTS):
        event = Event(name=name, venue=venue, starts_at=today + timedelta(days=7 * (index + 1)))
        session.add(event)
        await session.flush()
        for row in ROWS:
            for number in range(1, SEATS_PER_ROW + 1):
                label = f"{row}{number}"
                status = "reserved" if label in ("A1", "A2") else "held" if label == "B3" else "free"
                session.add(Seat(event_id=event.id, label=label, status=status))
    await session.commit()
