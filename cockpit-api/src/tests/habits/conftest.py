"""Fixtures shared by the habits endpoint tests."""

from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def admin_client(mock_db, mock_admin_user) -> AsyncIterator[AsyncClient]:
    """Client authenticated as an admin (passes every permission check)."""
    from src.core.database import get_db
    from src.main import app
    from src.services.authentication.dependencies import get_current_user

    async def _get_db():
        yield mock_db

    async def _get_current_user():
        return mock_admin_user

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _get_current_user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
async def unauthenticated_client(mock_db) -> AsyncIterator[AsyncClient]:
    from src.core.database import get_db
    from src.main import app

    async def _get_db():
        yield mock_db

    app.dependency_overrides[get_db] = _get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
