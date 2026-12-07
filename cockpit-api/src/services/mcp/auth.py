import logging
from datetime import datetime, timezone

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from uuid import UUID

from src.core.config import settings
from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.permissions import MCP_USER_SCOPE_KEY, user_has_permission

logger = logging.getLogger(__name__)


class MCPOAuthMiddleware:
    """Lets only requests with a valid OAuth access token of a user holding `mcp.read` (or an Admin) through to the MCP app.

    The token's user id goes into `scope[MCP_USER_SCOPE_KEY]` for the per-tool checks in `mcp/permissions.py`.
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
            user_id = await self._validate_oauth_token(token)
            has_door = user_id is not None and await user_has_permission(user_id, Features.MCP, Actions.READ)
        except Exception:
            logger.exception("Error authorizing MCP request")
            await self._send_503(scope, receive, send)
            return

        if user_id is not None:
            if not has_door:
                await self._send_403(scope, receive, send)
                return
            scope[MCP_USER_SCOPE_KEY] = str(user_id)
            await self.app(scope, receive, send)
            return

        await self._send_401(scope, receive, send)

    async def _validate_oauth_token(self, token: str) -> UUID | None:
        """The token's user id when it is a stored, unrevoked, unexpired Access token (stamps its last use), else None."""
        from src.services.oauth import repository as oauth_repository
        from src.core.database import async_session_maker

        async with async_session_maker() as db:
            record = await oauth_repository.get_oauth_access_token(db, token)
            if record is None:
                return None
            if record.is_revoked:
                return None
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            if record.expires_at <= now:
                return None
            await oauth_repository.update_oauth_access_token_last_used(db, token)
            return UUID(str(record.user_id))

    async def _send_503(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 503: the token could not be checked (e.g. database down); a client must not treat it as a bad token."""
        response = JSONResponse({"detail": "Service Unavailable"}, status_code=503)
        await response(scope, receive, send)

    async def _send_403(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 403: the token is valid but its user may not use MCP."""
        response = JSONResponse({"detail": "Forbidden: missing mcp.read permission"}, status_code=403)
        await response(scope, receive, send)

    async def _send_401(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Reply 401 with the protected-resource metadata URL so clients can start the OAuth flow."""
        base = settings.OAUTH_SERVER_URL.rstrip("/")
        resource_metadata_url = f"{base}/.well-known/oauth-protected-resource"
        response = JSONResponse(
            {"detail": "Unauthorized"},
            status_code=401,
            headers={"WWW-Authenticate": f'Bearer resource_metadata="{resource_metadata_url}"'},
        )
        await response(scope, receive, send)
