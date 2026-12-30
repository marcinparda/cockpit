"""Fixtures for the Meeple Narrator route tests: an in-memory repository and a temporary recordings folder."""

import uuid
from collections.abc import Callable, Iterator
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from src.tests.factories import make_admin_user, make_user


class FakeStore:
    """The Narrator's tables, held in a list."""

    def __init__(self) -> None:
        self.games: list = []
        self.pending: list = []

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from src.services.meeple import repository
        from src.services.meeple.models import NarratorGame

        async def list_games(db):
            return list(self.games)

        async def get_game(db, game_id):
            return next((g for g in self.games if g.id == game_id), None)

        async def create_game(db, game: NarratorGame):
            game.id = uuid.uuid4()
            game.recordings = []
            self.games.append(game)
            return game

        async def save_game(db, game):
            return game

        async def delete_game(db, game):
            self.games.remove(game)

        async def add_recording(db, game, recording):
            recording.id = uuid.uuid4()
            game.recordings.append(recording)
            self.pending.append((game, recording))
            return recording

        async def commit(db):
            self.pending.clear()

        async def rollback(db):
            for game, recording in self.pending:
                game.recordings.remove(recording)
            self.pending.clear()

        async def delete_recording(db, game, recording):
            game.recordings.remove(recording)

        for fake in (
            list_games,
            get_game,
            create_game,
            save_game,
            delete_game,
            add_recording,
            commit,
            rollback,
            delete_recording,
        ):
            monkeypatch.setattr(repository, fake.__name__, fake)


@pytest.fixture(autouse=True)
def no_rate_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.common.middleware.rate_limit import RateLimitMiddleware

    monkeypatch.setattr(RateLimitMiddleware, "_get_rate_limit_rule", lambda self, request: None)


@pytest.fixture(autouse=True)
def recordings_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    from src.core.config import settings

    monkeypatch.setattr(settings, "MEEPLE_RECORDINGS_PATH", str(tmp_path / "recordings"))
    return tmp_path / "recordings"


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> FakeStore:
    fake = FakeStore()
    fake.install(monkeypatch)
    return fake


@pytest.fixture
def as_user(monkeypatch: pytest.MonkeyPatch) -> Iterator[Callable[..., AsyncClient]]:
    """A client that acts as the given User (an admin by default); `permissions` is what a plain User holds."""
    from src.core.database import get_db
    from src.main import app
    from src.services.authentication.dependencies import get_current_user

    db = AsyncMock()

    async def _get_db():
        yield db

    app.dependency_overrides[get_db] = _get_db
    held: set[tuple[str, str]] = set()

    async def has_user_permission(_db, _user_id, feature, action) -> bool:
        return (feature.value, action.value) in held

    monkeypatch.setattr(
        "src.services.authorization.permissions.dependencies.permissions_service.has_user_permission",
        has_user_permission,
    )

    def _client(user: MagicMock | None = None, permissions: set[tuple[str, str]] | None = None) -> AsyncClient:
        acting = user or make_admin_user(id=uuid.uuid4())
        held.update(permissions or set())

        async def _current():
            return acting

        app.dependency_overrides[get_current_user] = _current
        return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    yield _client
    app.dependency_overrides.clear()


@pytest.fixture
def api(as_user, store) -> SimpleNamespace:
    return SimpleNamespace(client=as_user(), as_user=as_user, store=store, make_user=make_user)
