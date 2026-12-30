import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src.common.middleware.jwt_validation import JWTValidationMiddleware
from src.common.middleware.rate_limit import RateLimitMiddleware
from src.common.middleware.request_context import REQUEST_ID_HEADER, RequestContextMiddleware
from src.core import metrics, tracing
from src.core.config import settings
from src.core.logging import configure_logging
from src.core.scheduler import task_scheduler
from src.services.authentication.router import router as authentication_router
from src.services.authorization.router import router as authorization_router
from src.services.brain import search as brain_search
from src.services.brain import service as brain_service
from src.services.brain.errors import BrainError, http_status_for
from src.services.brain.router import router as brain_router
from src.services.dashboard.router import router as dashboard_router
from src.services.habits.router import router as habits_router
from src.services.health.router import router as health_router
from src.services.mcp.auth import MCPOAuthMiddleware
from src.services.mcp.server import mcp_asgi
from src.services.meeple.router import router as meeple_router
from src.services.oauth.router import router as oauth_router
from src.services.redis_store.router import router as redis_store_router
from src.services.users.router import router as users_router
from src.services.vikunja.router import router as vikunja_router
from src.services.year_goals.router import router as year_goals_router

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Manage application lifespan events."""
    from redis.asyncio import from_url

    from src.services.mcp import server as mcp_server
    from src.services.mcp import telemetry

    logger.info("Starting up FastAPI application")
    try:
        metrics.configure(settings.OTEL_EXPORTER_OTLP_ENDPOINT)
        tracing.configure(settings.OTEL_EXPORTER_OTLP_ENDPOINT)
        telemetry.set_sink(
            telemetry.build_sink(settings.LANGFUSE_PUBLIC_KEY, settings.LANGFUSE_SECRET_KEY, settings.LANGFUSE_HOST)
        )
        mcp_server.redis_client = from_url(settings.REDIS_STORE_URL, encoding="utf-8", decode_responses=False)
        await task_scheduler.start()
        await brain_service.check_vault_writable(settings.BRAIN_NOTES_PATH)
        await brain_search.init_index(settings.BRAIN_NOTES_PATH)
        await brain_service.rebuild_search_index(settings.BRAIN_NOTES_PATH)
        logger.info("Application startup completed")
    except Exception:
        logger.exception("Failed to start application")
        raise

    async with mcp_server.mcp.session_manager.run():
        yield

    logger.info("Shutting down FastAPI application")
    try:
        if mcp_server.redis_client is not None:
            await mcp_server.redis_client.aclose()
        await task_scheduler.stop()
        metrics.shutdown()
        tracing.shutdown()
        logger.info("Application shutdown completed")
    except Exception:
        logger.exception("Error during application shutdown")


app = FastAPI(title="Cockpit API", version="0.1.0", docs_url="/api/docs", lifespan=lifespan)


@app.exception_handler(BrainError)
async def brain_error_handler(_request: Request, exc: BrainError) -> JSONResponse:
    return JSONResponse(status_code=http_status_for(exc), content={"error": exc.to_dict()})


origins: list[str] = (
    [str(origin) for origin in settings.CORS_ORIGINS]
    if isinstance(settings.CORS_ORIGINS, list)
    else [str(settings.CORS_ORIGINS)]
)

# The last middleware added is the outermost. CORS is outermost so every response carries its headers, the generic 500
# from RequestContextMiddleware and the 401 from JWT validation included; RequestContextMiddleware wraps the rest so
# every log line they write carries the request ID.
app.add_middleware(RateLimitMiddleware)
app.add_middleware(JWTValidationMiddleware)
app.add_middleware(RequestContextMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=settings.CORS_ALLOW_CREDENTIALS,
    allow_methods=settings.CORS_ALLOW_METHODS,
    allow_headers=settings.CORS_ALLOW_HEADERS,
    expose_headers=[REQUEST_ID_HEADER],
)

app.include_router(users_router, prefix="/api/v1/users")
app.include_router(authentication_router, prefix="/api/v1/authentication")
app.include_router(authorization_router, prefix="/api/v1/authorization")
app.include_router(redis_store_router, prefix="/api/v1/store")
app.include_router(vikunja_router, prefix="/api/v1/vikunja")
app.include_router(brain_router, prefix="/api/v1/brain")
app.include_router(health_router, prefix="/health", tags=["health"])
app.include_router(oauth_router, tags=["oauth"])
app.include_router(habits_router, prefix="/api/v1")
app.include_router(year_goals_router, prefix="/api/v1")
app.include_router(meeple_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1/dashboard", tags=["dashboard"])

app.mount("/mcp", MCPOAuthMiddleware(mcp_asgi))


@app.get("/", tags=["root"])
async def read_root() -> dict[str, str]:
    return {"message": "Welcome to the Cockpit API!"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("src.main:app", host="0.0.0.0", port=8000, reload=True)
