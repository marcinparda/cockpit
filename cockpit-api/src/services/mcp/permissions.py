"""Per-tool and per-resource permission checks for the MCP server.

The MCP auth middleware resolves the OAuth token to its user and OAuth client and stores them in the request scope
(`MCP_USER_SCOPE_KEY`, `MCP_CLIENT_SCOPE_KEY`). Every tool and resource declares exactly one (Feature, Action) with `@requires`
(tools) or `@requires_resource` (resources) and the check reuses `permissions_service.has_user_permission`,
the same service behind REST `require_permission`, including the Admin bypass and the inactive-user rule.
"""

import functools
from collections.abc import Awaitable, Callable, Mapping
from typing import Any
from uuid import UUID

import httpx
from mcp.server.lowlevel.server import request_ctx
from mcp.types import CallToolResult, TextContent

from src.core import database
from src.services.authorization.permissions import service as permissions_service
from src.services.authorization.permissions.enums import Actions, Features

MCP_USER_SCOPE_KEY = "mcp_user_id"
MCP_CLIENT_SCOPE_KEY = "mcp_oauth_client"
PERMISSION_ATTR = "__mcp_permission__"


class McpPermissionDenied(Exception):
    """The current MCP user lacks a (Feature, Action)."""

    def __init__(self, feature: Features, action: Actions) -> None:
        self.feature = feature
        self.action = action
        super().__init__(f"permission denied: {feature.value}.{action.value}")


def _request_scope() -> Mapping[str, Any] | None:
    """The ASGI scope of the MCP message being handled, or None outside a request."""
    try:
        request = request_ctx.get().request
    except LookupError:
        return None
    return getattr(request, "scope", None)


def current_user_id() -> UUID | None:
    """The user the middleware resolved for the MCP message being handled, or None outside a request."""
    scope = _request_scope()
    raw = scope.get(MCP_USER_SCOPE_KEY) if scope else None
    return UUID(str(raw)) if raw else None


def current_oauth_client() -> dict[str, str] | None:
    """The OAuth client (`{"id", "name"}`) of the Access token behind the MCP message being handled, or None."""
    scope = _request_scope()
    return scope.get(MCP_CLIENT_SCOPE_KEY) if scope else None


async def user_has_permission(user_id: UUID, feature: Features, action: Actions) -> bool:
    """Admin bypass and inactive-user rejection live in `has_user_permission`."""
    async with database.async_session_maker() as db:
        return await permissions_service.has_user_permission(db, user_id, feature, action)


async def ensure_permission(feature: Features, action: Actions) -> None:
    """Raise McpPermissionDenied unless the current MCP user holds (feature, action). Fails closed without a user."""
    user_id = current_user_id()
    if user_id is None or not await user_has_permission(user_id, feature, action):
        raise McpPermissionDenied(feature, action)


def _denied_result(exc: McpPermissionDenied) -> CallToolResult:
    """The `isError` tool result for a denial, in the same `{"error": {...}}` shape as brain tool errors."""
    message = str(exc)
    payload = {"error": {"code": "permission_denied", "message": message, "details": {}}}
    return CallToolResult(
        content=[TextContent(type="text", text=message)],
        structuredContent=payload,
        isError=True,
    )


def _upstream_error_result(exc: httpx.HTTPStatusError) -> CallToolResult:
    """The `isError` result for an upstream HTTP failure. Only the status is reported: the upstream body and URL may hold personal data."""
    status = exc.response.status_code
    message = f"Upstream service returned HTTP {status}"
    payload = {"error": {"code": "upstream_error", "message": message, "details": {"status": status}}}
    return CallToolResult(
        content=[TextContent(type="text", text=message)],
        structuredContent=payload,
        isError=True,
    )


def requires[**P](
    feature: Features, action: Actions
) -> Callable[
    [Callable[P, Awaitable[Any]]], Callable[P, Awaitable[Any]]
]:  # Any: tools return anything FastMCP can serialise
    """Declare the permission an MCP tool needs. Put it directly under `@mcp.tool`; denial returns an `isError` result without running the tool, and an upstream HTTP error becomes an `upstream_error` result."""

    def decorator(fn: Callable[P, Awaitable[Any]]) -> Callable[P, Awaitable[Any]]:
        @functools.wraps(fn)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> Any:  # Any: see above
            """Check the permission, then run the tool."""
            try:
                await ensure_permission(feature, action)
                return await fn(*args, **kwargs)
            except McpPermissionDenied as exc:
                return _denied_result(exc)
            except httpx.HTTPStatusError as exc:
                return _upstream_error_result(exc)

        setattr(wrapper, PERMISSION_ATTR, (feature, action))
        return wrapper

    return decorator


def requires_resource[**P](
    feature: Features, action: Actions
) -> Callable[[Callable[P, Awaitable[str]]], Callable[P, Awaitable[str]]]:
    """Declare the permission an MCP resource needs. Put it directly under `@mcp.resource`; denial raises."""

    def decorator(fn: Callable[P, Awaitable[str]]) -> Callable[P, Awaitable[str]]:
        @functools.wraps(fn)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> str:
            """Check the permission, then read the resource."""
            await ensure_permission(feature, action)
            return await fn(*args, **kwargs)

        setattr(wrapper, PERMISSION_ATTR, (feature, action))
        return wrapper

    return decorator


def declared_permission(fn: Callable[..., Any]) -> tuple[Features, Actions] | None:
    """The (Feature, Action) a registered tool/resource function declared, or None."""
    return getattr(fn, PERMISSION_ATTR, None)
