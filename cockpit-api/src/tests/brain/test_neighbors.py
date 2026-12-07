"""brain neighbourhood walk (get_neighbors): BFS over the link graph."""

from pathlib import Path
from typing import TypedDict, cast
from unittest.mock import patch

import pytest

from src.services.brain import service
from src.services.brain.json_types import JsonMap
from src.services.brain.errors import BrainError, NoteNotFound
from src.tests.factories import make_note_file
from src.tests.json_results import untyped_json


@pytest.fixture
def vault(tmp_path: Path) -> Path:
    # A -part_of-> B -requires-> C -body-> D ; C -part_of-> A (cycle A→B→C→A) ; E -body-> A ; A -body-> [[Missing]]
    make_note_file(
        tmp_path, "A.md", body="Mentions [[Missing]].\n", title="A", type="skill", tags="[x]", part_of='"[[B]]"'
    )
    make_note_file(tmp_path, "B.md", title="B", type="skill", requires='["[[C]]"]')
    make_note_file(tmp_path, "C.md", body="See [[D]].\n", title="C", type="concept", part_of='"[[A]]"')
    make_note_file(tmp_path, "D.md", title="D")
    make_note_file(tmp_path, "E.md", body="Links [[A]] and [[A]] again.\n", title="E")
    return tmp_path


class _NodeRow(TypedDict):
    path: str
    distance: int


class _EdgeRow(TypedDict):
    from_path: str
    resolved_path: str | None
    relation: str


def _nodes(r: JsonMap) -> dict[str, int]:
    return {n["path"]: n["distance"] for n in cast(list[_NodeRow], r["nodes"])}


def _edges(r: JsonMap) -> set[tuple[str, str | None, str]]:
    return {(e["from_path"], e["resolved_path"], e["relation"]) for e in cast(list[_EdgeRow], r["edges"])}


class TestGetNeighbors:
    async def test_default_depth_two_both_directions(self, vault):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md"))
        assert _nodes(r) == {"A.md": 0, "B.md": 1, "C.md": 1, "E.md": 1, "D.md": 2}
        assert r["truncated"] is False
        start = r["nodes"][0]
        assert start == {"path": "A.md", "title": "A", "type": "skill", "tags": ["x"], "distance": 0}

    async def test_depth_clamped(self, vault):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=0, direction="out"))
        assert _nodes(r) == {"A.md": 0, "B.md": 1}
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=99, direction="out"))
        assert _nodes(r) == {"A.md": 0, "B.md": 1, "C.md": 2, "D.md": 3}

    async def test_cycle_visits_each_note_once_and_dedups_edges(self, vault):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=3, direction="out"))
        assert len(r["nodes"]) == len(_nodes(r))
        keys = [(e["from_path"], e["target"], e["heading"], e["source"]) for e in r["edges"]]
        assert len(keys) == len(set(keys))
        assert ("C.md", "A.md", "part_of") in _edges(r)

    async def test_duplicate_mentions_collapse_to_one_edge(self, vault):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=1, direction="in"))
        assert [(e["from_path"], e["resolved_path"]) for e in r["edges"] if e["from_path"] == "E.md"] == [
            ("E.md", "A.md")
        ]

    async def test_links_to_different_headings_stay_separate_edges(self, vault):
        make_note_file(vault, "H.md", body="See [[B#Setup]] and [[B#Usage]] and [[B#Setup]].\n", title="H")
        r = untyped_json(await service.get_neighbors(str(vault), "H.md", depth=1, direction="out"))
        assert sorted(e["heading"] for e in r["edges"]) == ["Setup", "Usage"]
        assert {e["resolved_path"] for e in r["edges"]} == {"B.md"}
        assert _nodes(r) == {"H.md": 0, "B.md": 1}

    @pytest.mark.parametrize(
        "direction,expected",
        [
            ("out", {"A.md": 0, "B.md": 1, "C.md": 2}),
            ("in", {"A.md": 0, "C.md": 1, "E.md": 1, "B.md": 2}),
            ("both", {"A.md": 0, "B.md": 1, "C.md": 1, "E.md": 1, "D.md": 2}),
        ],
    )
    async def test_direction(self, vault, direction, expected):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", direction=direction))
        assert _nodes(r) == expected

    async def test_relations_filter(self, vault):
        r = untyped_json(
            await service.get_neighbors(str(vault), "A.md", depth=3, direction="out", relations=["part_of", "requires"])
        )
        assert _nodes(r) == {"A.md": 0, "B.md": 1, "C.md": 2}
        assert {e["relation"] for e in r["edges"]} <= {"part_of", "requires"}
        r = untyped_json(
            await service.get_neighbors(str(vault), "A.md", depth=3, direction="out", relations=["part_of"])
        )
        assert _nodes(r) == {"A.md": 0, "B.md": 1}
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=3, direction="out", relations=None))
        assert "D.md" in _nodes(r)

    async def test_unresolved_link_is_edge_without_target_and_not_walked(self, vault):
        r = untyped_json(await service.get_neighbors(str(vault), "A.md", depth=1, direction="out"))
        [miss] = [e for e in r["edges"] if e["resolved_path"] is None]
        assert miss == {
            "from_path": "A.md",
            "resolved_path": None,
            "target": "Missing",
            "heading": None,
            "relation": "body",
            "source": "body",
            "resolved_by": None,
            "ambiguous": False,
        }
        assert None not in _nodes(r)

    async def test_ambiguous_link_flagged_and_walked(self, vault):
        make_note_file(vault, "x/D.md", title="D2")
        r = untyped_json(await service.get_neighbors(str(vault), "C.md", depth=1, direction="out", relations=["body"]))
        [e] = r["edges"]
        assert e["ambiguous"] is True and e["resolved_path"] in _nodes(r)

    async def test_node_cap_truncates(self, vault):
        links = ", ".join(f'"[[N{i}]]"' for i in range(60))
        make_note_file(vault, "Hub.md", title="Hub", related=f"[{links}]")
        for i in range(60):
            make_note_file(vault, f"n/N{i}.md", title=f"N{i}")
        r = untyped_json(await service.get_neighbors(str(vault), "Hub.md", depth=1, direction="out"))
        assert len(r["nodes"]) == service.NEIGHBORS_MAX_NODES and r["truncated"] is True
        assert all(e["resolved_path"] in _nodes(r) for e in r["edges"])

    async def test_missing_note_and_bad_direction(self, vault):
        with pytest.raises(NoteNotFound):
            await service.get_neighbors(str(vault), "nope.md")
        with pytest.raises(BrainError):
            await service.get_neighbors(str(vault), "A.md", direction="sideways")

    async def test_scans_index_once_per_call(self, vault):
        real = service._scan
        with (
            patch.object(service, "_scan", side_effect=real) as scan,
            patch.object(service, "_resolver", side_effect=service._resolver) as resolver,
        ):
            await service.get_neighbors(str(vault), "A.md", depth=3)
        assert scan.call_count == 1 and resolver.call_count == 1
