"""The seeded Tile catalog mirrors the Dashboard's former hardcoded list and every Tile has a URL setting."""

import importlib.util
from pathlib import Path

import pytest

from src.services.dashboard import tile_urls

SEED_MIGRATION = Path(__file__).parents[3] / "alembic/versions/b8c9d0e1f2a3_seed_dashboard_tiles.py"


def load_seeded_tiles() -> list[dict]:
    spec = importlib.util.spec_from_file_location("seed_dashboard_tiles", SEED_MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.TILES


def test_seed_reproduces_former_catalog_order_and_access_rules():
    tiles = load_seeded_tiles()

    assert [(t["key"], t["feature"], t["role"]) for t in tiles] == [
        ("syncthing", "brain", None),
        ("twodo", "vikunja", None),
        ("actual-budget", None, "Admin"),
        ("cv", None, "Admin"),
        ("redis-store", "redis_store", None),
        ("habits", "habits", None),
        ("storybook", None, "Admin"),
    ]


def test_every_seeded_tile_has_a_url_setting():
    for tile in load_seeded_tiles():
        assert tile_urls.tile_url(tile["key"]).startswith("http")


def test_tile_without_a_url_setting_raises_a_clear_error():
    with pytest.raises(RuntimeError, match="no-such-tile"):
        tile_urls.tile_url("no-such-tile")
