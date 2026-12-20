"""Task definitions for background operations."""

import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.core.database import async_session_maker
from src.services.authentication.magic_links import service as magic_links_service
from src.services.authentication.tokens import token_cleanup_repository

logger = logging.getLogger(__name__)


async def cleanup_expired_tokens(db: AsyncSession) -> dict[str, Any]:
    """Clean up expired tokens from the database."""
    now = datetime.now(UTC)
    now_naive = now.replace(tzinfo=None)

    access_deleted = await token_cleanup_repository.delete_expired_access_tokens(db, now_naive)
    refresh_deleted = await token_cleanup_repository.delete_expired_refresh_tokens(db, now_naive)

    magic_links_deleted = await magic_links_service.delete_expired(db)

    return {
        "expired_access_tokens_deleted": access_deleted,
        "expired_refresh_tokens_deleted": refresh_deleted,
        "expired_magic_link_requests_deleted": magic_links_deleted,
        "cleanup_time": now,
    }


async def cleanup_old_revoked_tokens(db: AsyncSession, retention_days: int | None = None) -> dict[str, Any]:
    """Clean up old revoked tokens that are past retention period."""

    if retention_days is None:
        retention_days = settings.TOKEN_CLEANUP_RETENTION_DAYS

    cutoff_date = datetime.now(UTC) - timedelta(days=retention_days)
    cutoff_date_naive = cutoff_date.replace(tzinfo=None)

    access_deleted = await token_cleanup_repository.delete_old_revoked_access_tokens(db, cutoff_date_naive)
    refresh_deleted = await token_cleanup_repository.delete_old_revoked_refresh_tokens(db, cutoff_date_naive)

    return {
        "old_revoked_access_tokens_deleted": access_deleted,
        "old_revoked_refresh_tokens_deleted": refresh_deleted,
        "retention_days": retention_days,
        "cutoff_date": cutoff_date,
        "cleanup_time": datetime.now(UTC),
    }


async def get_token_statistics(db: AsyncSession) -> dict[str, Any]:
    """Get token usage statistics."""
    now = datetime.now(UTC)
    now_naive = now.replace(tzinfo=None)

    access_total = await token_cleanup_repository.count_access_tokens_total(db)
    access_active = await token_cleanup_repository.count_access_tokens_active(db, now_naive)
    access_revoked = await token_cleanup_repository.count_access_tokens_revoked(db)
    access_expired = await token_cleanup_repository.count_access_tokens_expired(db, now_naive)

    refresh_total = await token_cleanup_repository.count_refresh_tokens_total(db)
    refresh_active = await token_cleanup_repository.count_refresh_tokens_active(db, now_naive)
    refresh_revoked = await token_cleanup_repository.count_refresh_tokens_revoked(db)
    refresh_expired = await token_cleanup_repository.count_refresh_tokens_expired(db, now_naive)

    return {
        "access_tokens": {
            "total": access_total,
            "active": access_active,
            "revoked": access_revoked,
            "expired": access_expired,
        },
        "refresh_tokens": {
            "total": refresh_total,
            "active": refresh_active,
            "revoked": refresh_revoked,
            "expired": refresh_expired,
        },
        "generated_at": now,
    }


async def comprehensive_token_cleanup(
    retention_days: int | None = None, batch_size: int | None = None
) -> dict[str, Any]:
    """
    Perform comprehensive token cleanup including expired and old revoked tokens.

    Args:
        retention_days: Days to retain revoked tokens
        batch_size: Number of tokens to process in each batch

    Returns:
        Dictionary containing cleanup statistics
    """
    start_time = datetime.now(UTC)
    cleanup_stats: dict[str, object] = {
        "start_time": start_time,
        "success": False,
        "error": None,
        "expired_cleanup": {},
        "revoked_cleanup": {},
        "total_deleted": 0,
    }

    try:
        logger.info("Starting comprehensive token cleanup")

        async with async_session_maker() as db:
            # Clean up expired tokens
            logger.info("Cleaning up expired tokens")
            expired_stats = await cleanup_expired_tokens(db)
            cleanup_stats["expired_cleanup"] = expired_stats

            # Clean up old revoked tokens
            logger.info("Cleaning up old revoked tokens")
            revoked_stats = await cleanup_old_revoked_tokens(db, retention_days)
            cleanup_stats["revoked_cleanup"] = revoked_stats

            # Calculate totals
            total_deleted = (
                expired_stats.get("expired_access_tokens_deleted", 0)
                + expired_stats.get("expired_refresh_tokens_deleted", 0)
                + revoked_stats.get("old_revoked_access_tokens_deleted", 0)
                + revoked_stats.get("old_revoked_refresh_tokens_deleted", 0)
            )
            cleanup_stats["total_deleted"] = total_deleted
            cleanup_stats["success"] = True

            logger.info(f"Token cleanup completed successfully. Total tokens deleted: {total_deleted}")

    except Exception as e:
        logger.exception("Token cleanup failed")
        cleanup_stats["error"] = str(e)
        cleanup_stats["success"] = False

    finally:
        end_time = datetime.now(UTC)
        cleanup_stats["end_time"] = end_time
        cleanup_stats["duration"] = (end_time - start_time).total_seconds()

    return cleanup_stats


async def get_cleanup_statistics() -> dict[str, Any]:
    """Get current token statistics for monitoring."""
    try:
        async with async_session_maker() as db:
            stats = await get_token_statistics(db)
            return {"success": True, "statistics": stats, "generated_at": datetime.now(UTC)}
    except Exception as e:
        logger.exception("Failed to get token statistics")
        return {"success": False, "error": str(e), "generated_at": datetime.now(UTC)}


async def validate_cleanup_health() -> dict[str, Any]:
    """Validate the health of the cleanup system."""
    checks: dict[str, object] = {}
    health_status: dict[str, object] = {"healthy": True, "checks": checks, "timestamp": datetime.now(UTC)}

    try:
        # Check database connectivity
        async with async_session_maker() as db:
            stats = await get_token_statistics(db)
            checks["database"] = {"status": "healthy", "message": "Database connection successful"}
            checks["token_stats"] = stats

    except Exception as e:
        health_status["healthy"] = False
        checks["database"] = {"status": "unhealthy", "message": f"Database connection failed: {e!s}"}
        logger.exception("Health check failed")

    return health_status


async def daily_token_cleanup_task(retention_days: int | None = None, batch_size: int | None = None) -> dict[str, Any]:
    """
    Main daily token cleanup task function.

    This task is designed to be called by the scheduler or manually
    for maintenance operations.

    Args:
        retention_days: Override default retention period for revoked tokens
        batch_size: Override default batch size for processing

    Returns:
        Dictionary containing detailed cleanup results and statistics
    """
    task_start = datetime.now(UTC)
    task_id = f"token_cleanup_{task_start.strftime('%Y%m%d_%H%M%S')}"

    logger.info(f"[{task_id}] Starting daily token cleanup task")

    # Use defaults from settings if not provided
    if retention_days is None:
        retention_days = settings.TOKEN_CLEANUP_RETENTION_DAYS
    if batch_size is None:
        batch_size = settings.TOKEN_CLEANUP_BATCH_SIZE

    task_result: dict[str, object] = {
        "task_id": task_id,
        "start_time": task_start,
        "retention_days": retention_days,
        "batch_size": batch_size,
        "success": False,
        "error": None,
        "cleanup_stats": {},
        "health_check": {},
    }

    try:
        # Perform health check before cleanup
        logger.info(f"[{task_id}] Performing pre-cleanup health check")
        health_status = await validate_cleanup_health()
        task_result["health_check"] = health_status

        if not health_status["healthy"]:
            raise RuntimeError("Pre-cleanup health check failed")

        # Execute comprehensive cleanup
        logger.info(f"[{task_id}] Executing comprehensive token cleanup")
        cleanup_stats = await comprehensive_token_cleanup(retention_days=retention_days, batch_size=batch_size)
        task_result["cleanup_stats"] = cleanup_stats

        if not cleanup_stats["success"]:
            raise RuntimeError(f"Cleanup operation failed: {cleanup_stats.get('error')}")

        # Log success metrics
        total_deleted = cleanup_stats["total_deleted"]
        duration = cleanup_stats["duration"]

        logger.info(
            f"[{task_id}] Token cleanup completed successfully - "
            f"Deleted: {total_deleted} tokens, Duration: {duration:.2f}s"
        )

        task_result["success"] = True

    except Exception as e:
        error_msg = f"Token cleanup task failed: {e!s}"
        logger.exception(f"[{task_id}] {error_msg}")
        task_result["error"] = error_msg
        task_result["success"] = False

    finally:
        end_time = datetime.now(UTC)
        task_result["end_time"] = end_time
        task_result["total_duration"] = (end_time - task_start).total_seconds()

        logger.info(
            f"[{task_id}] Task completed - "
            f"Success: {task_result['success']}, "
            f"Duration: {task_result['total_duration']:.2f}s"
        )

    return task_result


async def manual_token_cleanup(
    cleanup_expired: bool = True,
    cleanup_revoked: bool = True,
    retention_days: int | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    """
    Manual token cleanup function for administrative use.

    Args:
        cleanup_expired: Whether to clean up expired tokens
        cleanup_revoked: Whether to clean up old revoked tokens
        retention_days: Retention period for revoked tokens
        dry_run: If True, only simulate the cleanup without actual deletion

    Returns:
        Dictionary containing cleanup simulation or actual results
    """
    task_start = datetime.now(UTC)
    task_id = f"manual_cleanup_{task_start.strftime('%Y%m%d_%H%M%S')}"

    logger.info(f"[{task_id}] Starting manual token cleanup - Dry run: {dry_run}")

    result: dict[str, object] = {
        "task_id": task_id,
        "start_time": task_start,
        "dry_run": dry_run,
        "cleanup_expired": cleanup_expired,
        "cleanup_revoked": cleanup_revoked,
        "retention_days": retention_days or settings.TOKEN_CLEANUP_RETENTION_DAYS,
        "success": False,
        "statistics": {},
    }

    try:
        if dry_run:
            # Get statistics without actual cleanup
            stats_result = await get_cleanup_statistics()
            result["statistics"] = stats_result.get("statistics", {})
            logger.info(f"[{task_id}] Dry run completed - Current token statistics retrieved")
        else:
            # Perform actual cleanup based on parameters
            if cleanup_expired and cleanup_revoked:
                cleanup_stats = await comprehensive_token_cleanup(retention_days=retention_days)
            else:
                # Individual cleanup operations would need to be implemented
                # For now, use comprehensive cleanup
                cleanup_stats = await comprehensive_token_cleanup(retention_days=retention_days)

            result["cleanup_stats"] = cleanup_stats
            result["success"] = cleanup_stats["success"]

        result["success"] = True

    except Exception as e:
        logger.exception(f"[{task_id}] Manual cleanup failed")
        result["error"] = str(e)
        result["success"] = False

    finally:
        end_time = datetime.now(UTC)
        result["end_time"] = end_time
        result["duration"] = (end_time - task_start).total_seconds()

    return result
