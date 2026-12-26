import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app import config, tokens
from app.db import Base, User, engine, session_maker
from app.logs import REQUEST_ID_HEADER, RequestContextMiddleware, configure_logging, current_request_id


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    # No kept-alive connections: each request resolves the service name again and can reach another instance.
    limits = httpx.Limits(max_connections=100, max_keepalive_connections=0)
    async with (
        httpx.AsyncClient(base_url=config.RESERVATIONS_URL, timeout=10, limits=limits) as reservations,
        httpx.AsyncClient(base_url=config.PAYMENTS_URL, timeout=10, limits=limits) as payments,
    ):
        application.state.reservations = reservations
        application.state.payments = payments
        yield
    await engine.dispose()


logger = logging.getLogger(__name__)

configure_logging("gateway")
app = FastAPI(title="Reservations demo gateway", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[config.FRONTEND_ORIGIN],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=[REQUEST_ID_HEADER],
)
# Outermost, so even a 401 or a 502 carries the identifier.
app.add_middleware(RequestContextMiddleware, mint=True)


async def db_session() -> AsyncIterator[AsyncSession]:
    async with session_maker() as session:
        yield session


Db = Annotated[AsyncSession, Depends(db_session)]


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    created_at: datetime


class HoldCreate(BaseModel):
    seat_id: uuid.UUID


class PaymentCreate(BaseModel):
    payment_method: Literal["accepted_card", "declined_card"]


class SessionCreate(BaseModel):
    user_id: uuid.UUID


class SessionOut(BaseModel):
    token: str
    expires_at: int
    user: UserOut


async def current_user(db: Db, authorization: Annotated[str | None, Header()] = None) -> User:
    """The user of a valid demo login; 401 for a missing, malformed, tampered or expired one."""
    scheme, _, token = (authorization or "").partition(" ")
    user_id = tokens.verify(token, config.SESSION_SECRET) if scheme.lower() == "bearer" else None
    user = await db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Invalid or expired login", headers={"WWW-Authenticate": "Bearer"}
        )
    return user


@app.get("/health")
async def health(db: Db) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.post("/api/v1/users", status_code=status.HTTP_201_CREATED)
async def create_user(body: UserCreate, db: Db) -> UserOut:
    user = User(name=body.name.strip())
    db.add(user)
    await db.commit()
    return UserOut.model_validate(user)


@app.get("/api/v1/users")
async def list_users(db: Db) -> list[UserOut]:
    rows = await db.scalars(select(User).order_by(User.created_at))
    return [UserOut.model_validate(u) for u in rows]


@app.post("/api/v1/sessions", status_code=status.HTTP_201_CREATED)
async def log_in(body: SessionCreate, db: Db) -> SessionOut:
    user = await db.get(User, body.user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    token, expires_at = tokens.issue(user.id, config.SESSION_SECRET, config.SESSION_TTL_SECONDS)
    return SessionOut(token=token, expires_at=expires_at, user=UserOut.model_validate(user))


async def _forward(
    request: Request,
    path: str,
    *,
    service: Literal["reservations", "payments"] = "reservations",
    method: str = "GET",
    params: dict[str, str] | None = None,
    body: object = None,
) -> Response:
    """Send the request to a service and pass its status and body through; 502 when it can't be reached."""
    client: httpx.AsyncClient = getattr(request.app.state, service)
    try:
        upstream = await client.request(
            method,
            path,
            params=params,
            json=body,
            headers={REQUEST_ID_HEADER: current_request_id.get() or ""} if current_request_id.get() else None,
        )
    except httpx.HTTPError as error:
        logger.exception("Request to %s failed: %s", service, path)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"{service.capitalize()} is unavailable") from error
    return Response(upstream.content, upstream.status_code, media_type=upstream.headers.get("content-type"))


@app.get("/api/v1/events", dependencies=[Depends(current_user)])
async def list_events(request: Request) -> Response:
    return await _forward(request, "/api/v1/events")


@app.get("/api/v1/events/{event_id}/seats", dependencies=[Depends(current_user)])
async def list_seats(event_id: uuid.UUID, request: Request) -> Response:
    return await _forward(request, f"/api/v1/events/{event_id}/seats")


@app.post("/api/v1/reservations", status_code=status.HTTP_201_CREATED)
async def hold_seat(body: HoldCreate, request: Request, user: Annotated[User, Depends(current_user)]) -> Response:
    """The holder is always the logged-in user; the body can't name another."""
    return await _forward(
        request, "/api/v1/reservations", method="POST", body={"seat_id": str(body.seat_id), "user_id": str(user.id)}
    )


@app.get("/api/v1/reservations")
async def list_reservations(request: Request, user: Annotated[User, Depends(current_user)]) -> Response:
    """Only the logged-in user's reservations."""
    return await _forward(request, "/api/v1/reservations", params={"user_id": str(user.id)})


@app.post("/api/v1/reservations/{reservation_id}/payment", status_code=status.HTTP_202_ACCEPTED)
async def pay_for_reservation(
    reservation_id: uuid.UUID, body: PaymentCreate, request: Request, user: Annotated[User, Depends(current_user)]
) -> Response:
    """Pay for the logged-in user's hold. Reservations answers 404 for anyone else's, and asking twice charges once."""
    return await _forward(
        request,
        f"/api/v1/reservations/{reservation_id}/payment",
        method="POST",
        body={"user_id": str(user.id), "payment_method": body.payment_method},
    )


@app.get("/api/v1/payments")
async def list_payments(request: Request, user: Annotated[User, Depends(current_user)]) -> Response:
    """Only the logged-in user's payments."""
    return await _forward(request, "/api/v1/payments", service="payments", params={"user_id": str(user.id)})
