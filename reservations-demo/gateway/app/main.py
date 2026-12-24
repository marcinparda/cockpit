import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app import config, tokens
from app.db import Base, User, engine, session_maker


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    async with httpx.AsyncClient(base_url=config.RESERVATIONS_URL, timeout=10) as client:
        application.state.reservations = client
        yield
    await engine.dispose()


app = FastAPI(title="Reservations demo gateway", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[config.FRONTEND_ORIGIN],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


async def db_session() -> AsyncIterator[AsyncSession]:
    async with session_maker() as session:
        yield session


Db = Annotated[AsyncSession, Depends(db_session)]


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class UserOut(BaseModel):
    id: uuid.UUID
    name: str
    created_at: datetime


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
    user = User(name=body.name.strip() or "Anonymous")
    db.add(user)
    await db.commit()
    return UserOut(id=user.id, name=user.name, created_at=user.created_at)


@app.get("/api/v1/users")
async def list_users(db: Db) -> list[UserOut]:
    rows = await db.scalars(select(User).order_by(User.created_at))
    return [UserOut(id=u.id, name=u.name, created_at=u.created_at) for u in rows]


@app.post("/api/v1/sessions", status_code=status.HTTP_201_CREATED)
async def log_in(body: SessionCreate, db: Db) -> SessionOut:
    user = await db.get(User, body.user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    token, expires_at = tokens.issue(user.id, config.SESSION_SECRET, config.SESSION_TTL_SECONDS)
    return SessionOut(
        token=token, expires_at=expires_at, user=UserOut(id=user.id, name=user.name, created_at=user.created_at)
    )


async def _forward(request: Request, path: str) -> Response:
    client: httpx.AsyncClient = request.app.state.reservations
    try:
        upstream = await client.get(path)
    except httpx.HTTPError as error:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Reservations is unavailable") from error
    return Response(upstream.content, upstream.status_code, media_type=upstream.headers.get("content-type"))


@app.get("/api/v1/events", dependencies=[Depends(current_user)])
async def list_events(request: Request) -> Response:
    return await _forward(request, "/api/v1/events")


@app.get("/api/v1/events/{event_id}/seats", dependencies=[Depends(current_user)])
async def list_seats(event_id: uuid.UUID, request: Request) -> Response:
    return await _forward(request, f"/api/v1/events/{event_id}/seats")
