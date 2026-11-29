"""Pydantic schemas for the dashboard service."""

from pydantic import BaseModel


class TileResponse(BaseModel):
    """A Tile visible to the caller, with the caller's favorite flag."""

    key: str
    name: str
    description: str
    icon: str
    url: str
    # Catalog order, so a client can re-sort after toggling a favorite without a refetch.
    sort_order: int
    is_favorite: bool
