import logging
from datetime import UTC, datetime
from uuid import UUID

from starlette import status
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from src.core.config import settings
from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.permissions import MCP_CLIENT_SCOPE_KEY, MCP_USER_SCOPE_KEY, user_has_permission

logger = logging.getLogger(__name__)


class MCPOAuthMiddleware:
    """Lets only requests with a valid OAuth access token of a user holding `mcp.read` (or an Admin) through to the MCP app.

    The token's user id goes into `scope[MCP_USER_SCOPE_KEY]` for the per-tool checks in `mcp/permissions.py`;
    its OAuth client (id and name) goes into `scope[MCP_CLIENT_SCOPE_KEY]` for tool-call telemetry.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        auth = headers.get(b"authorization", b"").decode()

        if not auth.startswith("Bearer "):
            await self._send_401(scope, receive, send)
            return

        token = auth[len("Bearer ") :]

        try:
            identity = await self._validate_oauth_token(token)
            has_door = identity is not None and await user_has_permission(identity[0], Features.MCP, Actions.READ)
        except Exception:
            logger.exception("Error authorizing MCP request")
            await self._send_503(scope, receive, send)
            return

        if identity is not None:
            if not has_door:
                await self._send_403(scope, receive, send)
                return
            user_id, client = identity
            scope[MCP_USER_SCOPE_KEY] = str(user_id)
            scope[MCP_CLIENT_SCOPE_KEY] = client
            await self.app(scope, receive, send)
            return

        await self._send_401(scope, receive, send)

    async def _validate_oauth_token(self, token: str) -> tuple[UUID, dict[str, str]] | None:
        """The token's user id and OAuth client (`{"id", "name"}`) when it is a stored, unrevoked, unexpired Access token (stamps its last use), else None."""
        from src.core.database import async_session_maker
        from src.services.oauth import repository as oauth_repository

        async with async_session_maker() as db:
            record = await oauth_repository.get_oauth_access_token(db, token)
            if record is None:
                return None
            if record.is_revoked:
                return None
            now = datetime.now(UTC).replace(tzinfo=None)
            if record.expires_at <= now:
                return None
            await oauth_repository.update_oauth_access_token_last_used(db, token)
            client = await oauth_repository.get_oauth_client_by_client_id(db, record.client_id)
            client_id = str(record.client_id)
            return UUID(str(record.user_id)), {"id": client_id, "name": client.client_name if client else client_id}

    async def _send_503(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 503: the token could not be checked (e.g. database down); a client must not treat it as a bad token."""
        response = JSONResponse({"detail": "Service Unavailable"}, status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
        await response(scope, receive, send)

    async def _send_403(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 403: the token is valid but its user may not use MCP."""
        response = JSONResponse(
            {"detail": "Forbidden: missing mcp.read permission"}, status_code=status.HTTP_403_FORBIDDEN
        )
        await response(scope, receive, send)

    async def _send_401(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 401 with the protected-resource metadata URL so clients can start the OAuth flow."""
        base = settings.OAUTH_SERVER_URL.rstrip("/")
        resource_metadata_url = f"{base}/.well-known/oauth-protected-resource"
        response = JSONResponse(
            {"detail": "Unauthorized"},
            status_code=status.HTTP_401_UNAUTHORIZED,
            headers={"WWW-Authenticate": f'Bearer resource_metadata="{resource_metadata_url}"'},
        )
        await response(scope, receive, send)
