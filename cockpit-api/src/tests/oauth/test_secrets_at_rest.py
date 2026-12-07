"""Hashing at rest, single use and rotation of OAuth secrets, against a real (SQLite) database."""

import asyncio
import base64
import hashlib
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException
from sqlalchemy import event, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.core.database import Base
from src.services.authentication.tokens.models import *  # noqa: F401,F403 - register tables
from src.services.authorization.permissions.models import *  # noqa: F401,F403
from src.services.authorization.roles.models import *  # noqa: F401,F403
from src.services.authorization.user_permissions.models import *  # noqa: F401,F403
from src.services.oauth import repository, service
from src.services.oauth.models import OAuthAccessToken, OAuthAuthorizationCode
from src.services.users.models import *  # noqa: F401,F403

_TABLES = ("user_roles", "users", "oauth_clients", "oauth_authorization_codes", "oauth_access_tokens")
VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
CHALLENGE = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()
REDIRECT = "http://localhost/cb"
CLIENT = "client-1"


@pytest.fixture
async def session_maker(tmp_path):
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / 'oauth.db'}")

    @event.listens_for(engine.sync_engine, "connect")
    def _register_uuid_default(dbapi_connection, _):
        # SQLite has no gen_random_uuid(), the server default of every table id.
        dbapi_connection.create_function("gen_random_uuid", 0, lambda: uuid.uuid4().hex)

    async with engine.begin() as conn:
        # Only the tables this flow touches: other modules register Postgres-only (JSONB) tables too.
        tables = [Base.metadata.tables[n] for n in _TABLES]
        await conn.run_sync(lambda sync_conn: Base.metadata.create_all(sync_conn, tables=tables))
    yield async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    await engine.dispose()


@pytest.fixture
async def db(session_maker):
    async with session_maker() as session:
        yield session


async def _issue_code(db: AsyncSession) -> str:
    code = "code-" + uuid.uuid4().hex
    await repository.create_authorization_code(
        db,
        code,
        CLIENT,
        uuid.uuid4(),
        REDIRECT,
        "mcp",
        CHALLENGE,
        "S256",
        datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=5),
    )
    return code


async def _exchange(db: AsyncSession, code: str):
    return await service.exchange_code_for_token(db, code, REDIRECT, CLIENT, VERIFIER)


async def _rows(db: AsyncSession):
    db.expire_all()
    return (await db.execute(select(OAuthAccessToken).order_by(OAuthAccessToken.created_at))).scalars().all()


async def test_rows_hold_no_raw_secret(db):
    code = await _issue_code(db)
    tokens = await _exchange(db, code)

    dump = (await db.execute(text("SELECT code_hash FROM oauth_authorization_codes"))).scalars().all()
    dump += [
        v
        for row in (await db.execute(text("SELECT token_hash, refresh_token_hash FROM oauth_access_tokens"))).all()
        for v in row
    ]
    assert dump
    for raw in (code, tokens.access_token, tokens.refresh_token):
        assert raw not in dump
        assert hashlib.sha256(raw.encode()).hexdigest() in dump


async def test_issued_token_is_found_by_raw_value(db):
    tokens = await _exchange(db, await _issue_code(db))
    assert await repository.get_oauth_access_token(db, tokens.access_token) is not None
    assert await repository.get_oauth_access_token(db, "nope") is None


async def test_concurrent_code_exchanges_only_one_succeeds(session_maker):
    async with session_maker() as db:
        code = await _issue_code(db)

    async def attempt():
        async with session_maker() as db:
            return await _exchange(db, code)

    results = await asyncio.gather(attempt(), attempt(), return_exceptions=True)
    ok = [r for r in results if not isinstance(r, Exception)]
    bad = [r for r in results if isinstance(r, HTTPException)]
    assert len(ok) == 1 and len(bad) == 1
    assert bad[0].detail == "invalid_grant"


async def test_code_reuse_is_invalid_grant_and_revokes_first_token(db):
    code = await _issue_code(db)
    first = await _exchange(db, code)

    with pytest.raises(HTTPException) as exc:
        await _exchange(db, code)

    assert exc.value.detail == "invalid_grant"
    record = await repository.get_oauth_access_token(db, first.access_token)
    assert record is not None and record.is_revoked and record.refresh_token_is_revoked


async def test_rotated_refresh_token_reuse_revokes_whole_chain(db):
    first = await _exchange(db, await _issue_code(db))
    second = await service.refresh_oauth_token(db, first.refresh_token, CLIENT)
    assert second.refresh_token is not None
    third = await service.refresh_oauth_token(db, second.refresh_token, CLIENT)

    with pytest.raises(HTTPException) as exc:
        await service.refresh_oauth_token(db, first.refresh_token, CLIENT)

    assert exc.value.detail == "invalid_grant"
    latest = await repository.get_oauth_access_token(db, third.access_token)
    assert latest is not None and latest.is_revoked and latest.refresh_token_is_revoked
    assert len({r.grant_id for r in await _rows(db)}) == 1


async def test_refresh_rotation_works_and_revokes_old_pair(db):
    first = await _exchange(db, await _issue_code(db))
    second = await service.refresh_oauth_token(db, first.refresh_token, CLIENT)

    old = await repository.get_oauth_access_token(db, first.access_token)
    new = await repository.get_oauth_access_token(db, second.access_token)
    assert old is not None and old.is_revoked
    assert new is not None and not new.is_revoked


async def test_refresh_with_wrong_client_id_is_invalid_grant_and_keeps_token(db):
    first = await _exchange(db, await _issue_code(db))

    with pytest.raises(HTTPException) as exc:
        await service.refresh_oauth_token(db, first.refresh_token, "someone-else")

    assert exc.value.detail == "invalid_grant"
    record = await repository.get_oauth_access_token(db, first.access_token)
    assert record is not None and not record.is_revoked


async def test_separate_grants_are_not_revoked_together(db):
    a = await _exchange(db, await _issue_code(db))
    b = await _exchange(db, await _issue_code(db))
    await service.refresh_oauth_token(db, a.refresh_token, CLIENT)
    with pytest.raises(HTTPException):
        await service.refresh_oauth_token(db, a.refresh_token, CLIENT)

    other = await repository.get_oauth_access_token(db, b.access_token)
    assert other is not None and not other.is_revoked


def test_models_carry_no_plaintext_columns():
    assert not hasattr(OAuthAccessToken, "token")
    assert not hasattr(OAuthAccessToken, "refresh_token")
    assert not hasattr(OAuthAuthorizationCode, "code")
