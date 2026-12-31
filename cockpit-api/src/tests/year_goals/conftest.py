"""Fixtures for the Year Goals route tests: an in-memory repository and a controlled date."""

import uuid
from collections.abc import Callable, Iterator
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import IntegrityError

from src.services.year_goals.models import GoalCategory
from src.tests.factories import make_admin_user


class FakeStore:
    """The tables of the Year Goals service, held in lists."""

    def __init__(self) -> None:
        self.categories: list = []
        self.goals: list = []
        self.goal_loads = 0
        self.rival: str | None = None

    def install(self, monkeypatch: pytest.MonkeyPatch) -> None:
        from src.services.year_goals import clock, repository

        monkeypatch.setattr(clock, "today", lambda: date(2026, 3, 15))

        async def list_categories(db, user_id):
            return sorted((c for c in self.categories if c.user_id == user_id), key=lambda c: c.name)

        async def get_category(db, category_id, user_id):
            return next((c for c in self.categories if c.id == category_id and c.user_id == user_id), None)

        async def get_category_by_name(db, user_id, name):
            return next((c for c in self.categories if c.user_id == user_id and c.name == name), None)

        async def create_category(db, category):
            if self.rival == category.name:
                # A concurrent request inserted the same name first: the unique constraint reports the conflict.
                self.rival = None
                winner = GoalCategory(user_id=category.user_id, name=category.name)
                winner.id = uuid.uuid4()
                self.categories.append(winner)
                raise IntegrityError("INSERT", {}, Exception("duplicate key"))
            category.id = uuid.uuid4()
            self.categories.append(category)
            return category

        async def list_goals(db, user_id, year):
            return [g for g in self.goals if g.user_id == user_id and g.year == year]

        async def list_years(db, user_id):
            return sorted({g.year for g in self.goals if g.user_id == user_id}, reverse=True)

        async def create_goals(db, goals):
            return [await create_goal(db, goal) for goal in goals]

        async def get_goal(db, goal_id, user_id):
            self.goal_loads += 1
            return next((g for g in self.goals if g.id == goal_id and g.user_id == user_id), None)

        def give_ids(goal):
            for step in goal.steps:
                if getattr(step, "id", None) is None:
                    step.id = uuid.uuid4()

        async def create_goal(db, goal):
            goal.id = uuid.uuid4()
            give_ids(goal)
            goal.category = next((c for c in self.categories if c.id == goal.category_id), None)
            self.goals.append(goal)
            return goal

        async def update_goal(db, goal):
            give_ids(goal)
            goal.category = next((c for c in self.categories if c.id == goal.category_id), None)
            return goal

        async def delete_goal(db, goal):
            self.goals.remove(goal)

        async def add_to_month(db, goal, month, delta):
            from src.services.year_goals.models import GoalMonth

            record = next((m for m in goal.months if m.month == month), None)
            if record is None:
                goal.months.append(GoalMonth(month=month, amount=max(0, delta)))
            else:
                record.amount = max(0, record.amount + delta)
            return goal

        async def set_month(db, goal, month, amount, note):
            from src.services.year_goals.models import GoalMonth

            record = next((m for m in goal.months if m.month == month), None)
            if record is None:
                goal.months.append(GoalMonth(month=month, amount=amount, note=note))
                goal.months.sort(key=lambda m: m.month)
            else:
                record.amount, record.note = amount, note
            return goal

        async def clear_month(db, goal, month):
            goal.months[:] = [m for m in goal.months if m.month != month]
            return goal

        for fake in (
            list_categories,
            get_category,
            get_category_by_name,
            create_category,
            list_goals,
            list_years,
            get_goal,
            create_goal,
            create_goals,
            update_goal,
            delete_goal,
            add_to_month,
            set_month,
            clear_month,
        ):
            monkeypatch.setattr(repository, fake.__name__, fake)


@pytest.fixture(autouse=True)
def no_rate_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    """The route tests send more requests a minute than the general limit allows."""
    from src.common.middleware.rate_limit import RateLimitMiddleware

    monkeypatch.setattr(RateLimitMiddleware, "_get_rate_limit_rule", lambda self, request: None)


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> FakeStore:
    fake = FakeStore()
    fake.install(monkeypatch)
    return fake


@pytest.fixture
def set_today(monkeypatch: pytest.MonkeyPatch) -> Callable[[date], None]:
    from src.services.year_goals import clock

    def _set(day: date) -> None:
        monkeypatch.setattr(clock, "today", lambda: day)

    return _set


@pytest.fixture
def as_user() -> Iterator[Callable[..., AsyncClient]]:
    """Build a client that acts as a fresh admin User (admins pass every permission check)."""
    from src.core.database import get_db
    from src.main import app
    from src.services.authentication.dependencies import get_current_user

    db = AsyncMock()
    db.refresh = AsyncMock()

    async def _get_db():
        yield db

    app.dependency_overrides[get_db] = _get_db

    def _client(user: MagicMock | None = None) -> AsyncClient:
        acting = user or make_admin_user(id=uuid.uuid4())

        async def _current():
            return acting

        app.dependency_overrides[get_current_user] = _current
        return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    yield _client
    app.dependency_overrides.clear()


@pytest.fixture
def api(as_user, store, set_today) -> SimpleNamespace:
    """A client for one User, with the store and the date controlled (default: 2026-03-15)."""
    set_today(date(2026, 3, 15))
    return SimpleNamespace(client=as_user(), as_user=as_user, set_today=set_today, store=store)
