import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated

from fastapi import Depends, FastAPI
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app import config, consumers, messaging
from app.db import Base, Payment, engine, session_maker
from app.logs import RequestContextMiddleware, configure_logging


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    broker = await messaging.connect(config.BROKER_URL)
    await messaging.start_consumer(
        broker, consumers.PAYMENT_REQUESTS_QUEUE, consumers.PAYMENT_REQUESTS_KEY, consumers.handle_payment_request
    )
    await messaging.start_consumer(
        broker, consumers.REFUND_REQUESTS_QUEUE, consumers.REFUND_REQUESTS_KEY, consumers.handle_refund_request
    )
    relay = asyncio.create_task(messaging.relay_outbox(broker, session_maker))
    yield
    relay.cancel()
    await broker.close()
    await engine.dispose()


configure_logging("payments")
app = FastAPI(title="Payments", lifespan=lifespan)
app.add_middleware(RequestContextMiddleware)


async def db_session() -> AsyncIterator[AsyncSession]:
    async with session_maker() as session:
        yield session


Db = Annotated[AsyncSession, Depends(db_session)]


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reservation_id: uuid.UUID
    amount_cents: int
    currency: str
    status: str
    created_at: datetime


@app.get("/health")
async def health(db: Db) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/v1/payments")
async def list_payments(user_id: uuid.UUID, db: Db) -> list[PaymentOut]:
    rows = await db.scalars(select(Payment).where(Payment.user_id == user_id).order_by(Payment.created_at))
    return [PaymentOut.model_validate(p) for p in rows]
