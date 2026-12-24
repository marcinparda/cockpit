"""HTTP tests for the dashboard Tiles and Favorite tiles endpoints.

The repository and the caller's Permissions are replaced by an in-memory catalog,
so the tests exercise real service rules through the HTTP seam.
"""

import uuid
from collections.abc import AsyncGenerator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from src.core.config import settings
from src.services.authorization.permissions.enums import Actions, Features
from src.tests.factories import make_permission, make_tile, make_user

BRAIN_READ = uuid.uuid4()
ADMIN_ROLE = uuid.uuid4()


class FakeCatalog:
    """In-memory stand-in for the dashboard repository and the caller's Permissions."""

    def __init__(self, tiles: list[MagicMock]):
        self.tiles = {t.key: t for t in tiles}
        self.favorites: set[tuple[uuid.UUID, str]] = set()
        self.permissions: dict[uuid.UUID, list[MagicMock]] = {}
        self.grants: set[tuple[Features, Actions]] = {
            (Features.DASHBOARD, Actions.READ),
            (Features.DASHBOARD, Actions.UPDATE),
        }

    async def has_user_permission(self, _db, _user_id: uuid.UUID, feature: Features, action: Actions) -> bool:
        return (feature, action) in self.grants

    async def list_tiles(self, _db) -> list[MagicMock]:
        return sorted(self.tiles.values(), key=lambda t: t.sort_order)

    async def get_tile(self, _db, key: str) -> MagicMock | None:
        return self.tiles.get(key)

    async def list_favorite_tile_keys(self, _db, user_id: uuid.UUID) -> set[str]:
        return {key for uid, key in self.favorites if uid == user_id}

    async def add_favorite(self, _db, user_id: uuid.UUID, tile_key: str) -> None:
        self.favorites.add((user_id, tile_key))

    async def remove_favorite(self, _db, user_id: uuid.UUID, tile_key: str) -> None:
        self.favorites.discard((user_id, tile_key))

    async def get_user_permissions(self, _db, user_id: uuid.UUID) -> list[MagicMock]:
        return self.permissions.get(user_id, [])


def default_catalog() -> FakeCatalog:
    return FakeCatalog(
        [
            make_tile(key="syncthing", name="Syncthing", sort_order=0, permission_id=BRAIN_READ),
            make_tile(key="twodo", name="Twodo", sort_order=1),
            make_tile(key="cv", name="CV", sort_order=2, required_role_id=ADMIN_ROLE),
            make_tile(key="habits", name="Habits", sort_order=3),
        ]
    )


@pytest.fixture
def catalog() -> FakeCatalog:
    return default_catalog()


@pytest.fixture
def caller() -> MagicMock:
    return make_user()


@pytest.fixture
async def client(catalog: FakeCatalog, caller: MagicMock) -> AsyncGenerator[AsyncClient, None]:
    from src.core.database import get_db
    from src.main import app
    from src.services.authentication.dependencies import get_current_user

    async def _get_db():
        yield AsyncMock()

    async def _get_current_user():
        return caller

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_current_user] = _get_current_user
    repo = "src.services.dashboard.service.repository"
    with (
        patch(f"{repo}.list_tiles", catalog.list_tiles),
        patch(f"{repo}.get_tile", catalog.get_tile),
        patch(f"{repo}.list_favorite_tile_keys", catalog.list_favorite_tile_keys),
        patch(f"{repo}.add_favorite", catalog.add_favorite),
        patch(f"{repo}.remove_favorite", catalog.remove_favorite),
        patch(
            "src.services.dashboard.service.user_permissions_service.get_user_permissions",
            catalog.get_user_permissions,
        ),
        patch(
            "src.services.authorization.permissions.dependencies.permissions_service.has_user_permission",
            catalog.has_user_permission,
        ),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
    app.dependency_overrides.clear()


async def tile_keys(client: AsyncClient) -> list[str]:
    response = await client.get("/api/v1/dashboard/tiles")
    assert response.status_code == 200
    return [t["key"] for t in response.json()]


async def favorite_keys(client: AsyncClient) -> list[str]:
    response = await client.get("/api/v1/dashboard/tiles")
    return [t["key"] for t in response.json() if t["is_favorite"]]


class TestVisibility:
    async def test_tile_without_access_rule_is_visible_to_every_user(self, client):
        assert await tile_keys(client) == ["twodo", "habits"]

    async def test_permission_tile_is_visible_only_to_users_holding_the_permission(self, client, catalog, caller):
        catalog.permissions[caller.id] = [make_permission(id=BRAIN_READ)]

        assert await tile_keys(client) == ["syncthing", "twodo", "habits"]

    async def test_year_goals_tile_is_visible_only_to_users_holding_its_permission(self, client, catalog, caller):
        year_goals_read = uuid.uuid4()
        catalog.tiles["year-goals"] = make_tile(
            key="year-goals", name="Year Goals", sort_order=4, permission_id=year_goals_read
        )

        assert "year-goals" not in await tile_keys(client)

        catalog.permissions[caller.id] = [make_permission(id=year_goals_read)]

        assert "year-goals" in await tile_keys(client)

    async def test_role_tile_is_visible_only_to_users_holding_the_role(self, client, caller):
        caller.role_id = ADMIN_ROLE

        assert await tile_keys(client) == ["twodo", "cv", "habits"]

    async def test_response_carries_tile_fields_and_url_from_settings(self, client, monkeypatch):
        monkeypatch.setitem(settings.TILE_URLS, "twodo", "https://twodo.example")

        response = await client.get("/api/v1/dashboard/tiles")

        twodo = response.json()[0]
        assert twodo == {
            "key": "twodo",
            "name": "Twodo",
            "description": "Tile description",
            "icon": "star",
            "url": "https://twodo.example",
            "sort_order": 1,
            "is_favorite": False,
        }


class TestOrdering:
    async def test_favorites_come_first_each_group_in_catalog_order(self, client, caller):
        caller.role_id = ADMIN_ROLE

        await client.put("/api/v1/dashboard/tiles/habits/favorite")
        await client.put("/api/v1/dashboard/tiles/cv/favorite")

        assert await tile_keys(client) == ["cv", "habits", "twodo"]
        assert await favorite_keys(client) == ["cv", "habits"]

    async def test_other_users_favorites_do_not_leak(self, client, catalog):
        catalog.favorites.add((uuid.uuid4(), "habits"))

        assert await favorite_keys(client) == []


class TestToggleFavorite:
    async def test_put_marks_tile_as_favorite(self, client):
        response = await client.put("/api/v1/dashboard/tiles/habits/favorite")

        assert response.status_code == 204
        assert await favorite_keys(client) == ["habits"]

    async def test_delete_unmarks_tile(self, client):
        await client.put("/api/v1/dashboard/tiles/habits/favorite")

        response = await client.delete("/api/v1/dashboard/tiles/habits/favorite")

        assert response.status_code == 204
        assert await favorite_keys(client) == []

    async def test_repeated_put_and_delete_are_harmless(self, client):
        for _ in range(2):
            assert (await client.put("/api/v1/dashboard/tiles/habits/favorite")).status_code == 204
        assert await favorite_keys(client) == ["habits"]

        for _ in range(2):
            assert (await client.delete("/api/v1/dashboard/tiles/habits/favorite")).status_code == 204
        assert await favorite_keys(client) == []

    @pytest.mark.parametrize("method", ["PUT", "DELETE"])
    async def test_unknown_tile_returns_404(self, client, method):
        response = await client.request(method, "/api/v1/dashboard/tiles/nope/favorite")

        assert response.status_code == 404

    @pytest.mark.parametrize("method", ["PUT", "DELETE"])
    async def test_tile_not_visible_to_caller_returns_404(self, client, catalog, method):
        response = await client.request(method, "/api/v1/dashboard/tiles/cv/favorite")

        assert response.status_code == 404
        assert catalog.favorites == set()


class TestLostAccess:
    async def test_favorite_hides_without_access_and_returns_when_restored(self, client, catalog, caller):
        catalog.permissions[caller.id] = [make_permission(id=BRAIN_READ)]
        await client.put("/api/v1/dashboard/tiles/syncthing/favorite")

        catalog.permissions[caller.id] = []
        assert "syncthing" not in await tile_keys(client)

        catalog.permissions[caller.id] = [make_permission(id=BRAIN_READ)]
        assert await favorite_keys(client) == ["syncthing"]


class TestDashboardPermission:
    async def test_listing_tiles_needs_dashboard_read(self, client, catalog):
        catalog.grants.discard((Features.DASHBOARD, Actions.READ))

        response = await client.get("/api/v1/dashboard/tiles")

        assert response.status_code == 403

    async def test_adding_a_favorite_needs_dashboard_update(self, client, catalog, caller):
        catalog.grants.discard((Features.DASHBOARD, Actions.UPDATE))

        response = await client.put("/api/v1/dashboard/tiles/twodo/favorite")

        assert response.status_code == 403
        assert (caller.id, "twodo") not in catalog.favorites

    async def test_removing_a_favorite_needs_dashboard_update(self, client, catalog, caller):
        catalog.favorites.add((caller.id, "twodo"))
        catalog.grants.discard((Features.DASHBOARD, Actions.UPDATE))

        response = await client.delete("/api/v1/dashboard/tiles/twodo/favorite")

        assert response.status_code == 403
        assert (caller.id, "twodo") in catalog.favorites


class TestUnauthenticated:
    @pytest.fixture
    async def anonymous_client(self) -> AsyncGenerator[AsyncClient, None]:
        from src.core.database import get_db
        from src.main import app

        async def _get_db():
            yield AsyncMock()

        app.dependency_overrides[get_db] = _get_db
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            yield c
        app.dependency_overrides.clear()

    @pytest.mark.parametrize(
        "method,path",
        [
            ("GET", "/api/v1/dashboard/tiles"),
            ("PUT", "/api/v1/dashboard/tiles/twodo/favorite"),
            ("DELETE", "/api/v1/dashboard/tiles/twodo/favorite"),
        ],
    )
    async def test_returns_401(self, anonymous_client, method, path):
        response = await anonymous_client.request(method, path)

        assert response.status_code == 401
