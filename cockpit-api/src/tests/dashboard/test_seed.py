"""The seeded Tile catalog mirrors the Dashboard's former hardcoded list and every Tile has a URL setting."""

import importlib.util
from pathlib import Path

import pytest

from src.services.dashboard import tile_urls

VERSIONS = Path(__file__).parents[3] / "alembic/versions"
SEED_MIGRATION = VERSIONS / "b8c9d0e1f2a3_seed_dashboard_tiles.py"
MEEPLE_MIGRATION = VERSIONS / "1b7d9e4a6c20_seed_meeple_tile.py"
YEAR_GOALS_MIGRATION = VERSIONS / "7c2e5a9d1f84_add_year_goals_feature_and_tile.py"


def load_module(path: Path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_seeded_tiles() -> list[dict]:
    """The first seed's Tiles plus the Tiles later migrations added: Meeple for every User, Year Goals behind its Feature."""
    meeple = load_module(MEEPLE_MIGRATION).TILE
    year_goals = load_module(YEAR_GOALS_MIGRATION)
    return [
        *load_module(SEED_MIGRATION).TILES,
        {**meeple, "feature": None, "role": None},
        {**year_goals.TILE, "feature": year_goals.FEATURE, "role": None},
    ]


def test_seed_reproduces_former_catalog_order_and_access_rules_and_adds_meeple_and_year_goals():
    tiles = load_seeded_tiles()

    assert [(t["key"], t["feature"], t["role"]) for t in tiles] == [
        ("syncthing", "brain", None),
        ("twodo", "vikunja", None),
        ("actual-budget", None, "Admin"),
        ("cv", None, "Admin"),
        ("redis-store", "redis_store", None),
        ("habits", "habits", None),
        ("storybook", None, "Admin"),
        ("meeple", None, None),
        ("year-goals", "year_goals", None),
    ]


def test_every_seeded_tile_has_a_url_setting():
    for tile in load_seeded_tiles():
        assert tile_urls.tile_url(tile["key"]).startswith("http")


def test_tile_without_a_url_setting_raises_a_clear_error():
    with pytest.raises(RuntimeError, match="no-such-tile"):
        tile_urls.tile_url("no-such-tile")
