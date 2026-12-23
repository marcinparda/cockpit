"""Tile URLs from the `TILE_URLS` setting."""

from src.core.config import settings


def tile_url(key: str) -> str:
    """The Tile's URL from the `TILE_URLS` setting."""
    try:
        return settings.TILE_URLS[key]
    except KeyError:
        raise RuntimeError(f"Tile '{key}' has no URL in the TILE_URLS setting") from None
