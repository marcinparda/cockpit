"""Endpoint tests for the users router."""

import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, patch

from src.services.authentication.dependencies import get_current_user
from src.tests.factories import make_permission, make_user


def permissions_url(user_id: uuid.UUID) -> str:
    return f"/api/v1/users/{user_id}/permissions"


class TestAssignPermissionsEndpoint:
    async def test_returns_201_with_detail_and_count_for_admin(self, client, test_app, mock_admin_user):
        test_app.dependency_overrides[get_current_user] = lambda: mock_admin_user
        permissions = [make_permission(), make_permission()]
        permission_ids = [str(permission.id) for permission in permissions]
        save = AsyncMock(side_effect=lambda db, assignments: assignments)
        with (
            patch("src.services.users.service.repository.get_permissions_by_ids", AsyncMock(return_value=permissions)),
            patch("src.services.users.service.repository.get_existing_user_permissions", AsyncMock(return_value=[])),
            patch("src.services.users.service.repository.save_user_permissions", save),
        ):
            response = await client.post(permissions_url(uuid.uuid4()), json={"permission_ids": permission_ids})
        assert response.status_code == 201
        assert response.json() == {
            "detail": "Successfully assigned 2 permissions to user",
            "assigned_permissions": 2,
        }
        save.assert_awaited_once()

    async def test_returns_403_for_non_admin(self, client):
        save = AsyncMock()
        with patch("src.services.users.service.repository.save_user_permissions", save):
            response = await client.post(permissions_url(uuid.uuid4()), json={"permission_ids": [str(uuid.uuid4())]})
        assert response.status_code == 403
        assert response.json() == {"detail": "Admin role required"}
        save.assert_not_awaited()


class TestCreateUserEndpoint:
    async def test_returns_201_and_grants_the_dashboard_for_admin(self, client, test_app, mock_admin_user, mock_role):
        test_app.dependency_overrides[get_current_user] = lambda: mock_admin_user
        now = datetime.now(UTC)
        created = make_user(
            email="new@example.com", role=mock_role, created_by=mock_admin_user.id, created_at=now, updated_at=now
        )
        granted = [uuid.uuid4(), uuid.uuid4()]
        save = AsyncMock(return_value=created)
        with (
            patch("src.services.users.service.repository.get_user_by_email", AsyncMock(return_value=None)),
            patch("src.services.users.service.repository.get_role_by_id", AsyncMock(return_value=mock_role)),
            patch("src.services.users.service.repository.get_permission_ids", AsyncMock(return_value=granted)),
            patch("src.services.users.service.repository.save_user", save),
        ):
            response = await client.post(
                "/api/v1/users",
                json={"email": "new@example.com", "password": "Secure@Pass1", "role_id": str(mock_role.id)},
            )
        assert response.status_code == 201
        body = response.json()
        assert (body["id"], body["email"], body["role_id"]) == (str(created.id), "new@example.com", str(mock_role.id))
        assert save.await_args is not None
        assert save.await_args.args[2] == granted


class TestListUsersEndpoint:
    async def test_returns_200_with_user_list_for_admin(self, client, test_app, mock_admin_user):
        test_app.dependency_overrides[get_current_user] = lambda: mock_admin_user
        listed = [mock_admin_user]
        get_all = AsyncMock(return_value=listed)
        with patch("src.services.users.service.get_all_users", get_all):
            response = await client.get("/api/v1/users", params={"skip": 5, "limit": 10})
        assert response.status_code == 200
        assert [item["id"] for item in response.json()] == [str(mock_admin_user.id)]
        assert get_all.call_args.kwargs == {"skip": 5, "limit": 10}

    async def test_returns_403_for_non_admin(self, client):
        get_all = AsyncMock()
        with patch("src.services.users.service.get_all_users", get_all):
            response = await client.get("/api/v1/users")
        assert response.status_code == 403
        get_all.assert_not_awaited()

    async def test_returns_401_without_auth(self, client, test_app):
        del test_app.dependency_overrides[get_current_user]
        response = await client.get("/api/v1/users")
        assert response.status_code == 401
