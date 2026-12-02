import httpx

from src.core.config import settings


def make_actual_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=settings.ACTUAL_HTTP_API_URL,
        headers={"X-Api-Key": settings.ACTUAL_HTTP_API_KEY},
        timeout=15.0,
    )


def budget_path(path: str) -> str:
    """Path of `path` inside the configured budget, e.g. '/payees' -> '/v1/budgets/<sync id>/payees'."""
    return f"/v1/budgets/{settings.ACTUAL_BUDGET_SYNC_ID}{path}"
