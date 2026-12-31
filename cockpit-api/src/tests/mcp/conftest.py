"""Fixtures that stand in for the MCP auth middleware's resolved user in in-memory client sessions."""

import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from unittest.mock import MagicMock, patch

import pytest

from src.services.authorization.permissions.enums import Actions, Features
from src.tests.year_goals.conftest import store  # noqa: F401  the Year Goals fixture, shared with the route tests


@dataclass
class McpGrants:
    """What the fake MCP user may do. `admin` mirrors the Admin bypass; otherwise only `granted` pairs pass."""

    admin: bool = True
    granted: set[tuple[Features, Actions]] = field(default_factory=set)
    user_id: uuid.UUID | None = field(default_factory=uuid.uuid4)

    async def has_user_permission(self, db, user_id, feature: Features, action: Actions) -> bool:
        """Stand-in for `permissions_service.has_user_permission`."""
        return self.admin or (feature, action) in self.granted


@pytest.fixture(autouse=True)
def mcp_grants():
    """Every MCP test runs as an Admin user unless it edits the grants."""
    grants = McpGrants()

    @asynccontextmanager
    async def session_maker():
        yield MagicMock()

    with (
        patch("src.services.mcp.permissions.current_user_id", lambda: grants.user_id),
        patch("src.services.mcp.permissions.database.async_session_maker", session_maker),
        patch("src.services.mcp.permissions.permissions_service.has_user_permission", grants.has_user_permission),
    ):
        yield grants
