import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import Base, Event, Seat, engine, session_maker
from app.seed import seed


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    async with session_maker() as session:
        await seed(session)
    yield
    await engine.dispose()


app = FastAPI(title="Reservations", lifespan=lifespan)


async def db_session() -> AsyncIterator[AsyncSession]:
    async with session_maker() as session:
        yield session


Db = Annotated[AsyncSession, Depends(db_session)]


class EventOut(BaseModel):
    id: uuid.UUID
    name: str
    venue: str
    starts_at: datetime
    free_seats: int


class SeatOut(BaseModel):
    id: uuid.UUID
    label: str
    status: Literal["free", "held", "reserved"]


@app.get("/health")
async def health(db: Db) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/v1/events")
async def list_events(db: Db) -> list[EventOut]:
    free = func.count(Seat.id).filter(Seat.status == "free")
    rows = await db.execute(
        select(Event, free).outerjoin(Seat, Seat.event_id == Event.id).group_by(Event.id).order_by(Event.starts_at)
    )
    return [
        EventOut(id=e.id, name=e.name, venue=e.venue, starts_at=e.starts_at, free_seats=free_seats)
        for e, free_seats in rows
    ]


@app.get("/api/v1/events/{event_id}/seats")
async def list_seats(event_id: uuid.UUID, db: Db) -> list[SeatOut]:
    if await db.get(Event, event_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    rows = await db.scalars(select(Seat).where(Seat.event_id == event_id).order_by(Seat.label))
    return [SeatOut.model_validate(s, from_attributes=True) for s in rows]
