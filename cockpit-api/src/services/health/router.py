"""Health check and monitoring endpoints."""

from fastapi import APIRouter, HTTPException, status

from . import service
from .schemas import CleanupHealthResponse, HealthCheckResponse

router = APIRouter()


@router.get("", response_model=HealthCheckResponse)
async def health_check() -> HealthCheckResponse:
    """Basic health check endpoint."""
    return await service.HealthService.get_basic_health()


@router.get("/cleanup", response_model=CleanupHealthResponse)
async def cleanup_health_check() -> CleanupHealthResponse:
    """
    Get the health status of the token cleanup system.

    Returns information about:
    - Database connectivity
    - Scheduler status
    - Current token statistics
    - System configuration
    """
    try:
        return await service.HealthService.get_cleanup_health()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to get cleanup health status: {e!s}"
        ) from e
