"""The MCP tool-selection Eval's moving parts: the tool export, the stub server, and the JS Graders' own tests."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from evals.mcp_tools.export_tools import export_tools, main
from src.services.mcp.server import mcp

EVAL_DIR = Path(__file__).resolve().parents[3] / "evals" / "mcp_tools"
STUB = EVAL_DIR / "stub_server.py"


@pytest.fixture
async def exported(tmp_path: Path) -> Path:
    path = tmp_path / "tools.json"
    path.write_text(json.dumps(await export_tools()), encoding="utf-8")
    return path


async def test_export_matches_the_real_servers_tool_list(exported: Path):
    real = await mcp.list_tools()
    exported_tools = json.loads(exported.read_text(encoding="utf-8"))

    assert [t["name"] for t in exported_tools] == [t.name for t in real]
    for out, tool in zip(exported_tools, real, strict=True):
        assert out["description"] == tool.description
        assert out["inputSchema"] == tool.inputSchema


async def test_export_reflects_a_changed_description(monkeypatch):
    monkeypatch.setattr(mcp._tool_manager._tools["vikunja_list_projects"], "description", "CHANGED DESCRIPTION")

    exported_tools = await export_tools()

    assert (
        next(t for t in exported_tools if t["name"] == "vikunja_list_projects")["description"] == "CHANGED DESCRIPTION"
    )


def test_export_writes_the_file_it_is_given(tmp_path: Path):
    output = tmp_path / "nested" / "tools.json"
    assert main(["export_tools", str(output)]) == 0
    assert len(json.loads(output.read_text(encoding="utf-8"))) > 30


def test_export_without_an_output_path_fails():
    assert main(["export_tools"]) == 2


async def test_stub_serves_real_definitions_and_fixture_answers(exported: Path):
    params = StdioServerParameters(command=sys.executable, args=[str(STUB), str(exported)])
    async with stdio_client(params) as (read, write), ClientSession(read, write) as session:
        await session.initialize()

        listed = await session.list_tools()
        exported_tools = json.loads(exported.read_text(encoding="utf-8"))
        assert [t.name for t in listed.tools] == [t["name"] for t in exported_tools]
        assert listed.tools[0].description == exported_tools[0]["description"]

        projects = await session.call_tool("vikunja_list_projects", {})
        assert not projects.isError
        titles = {p["title"]: p["id"] for p in json.loads(projects.content[0].text)}  # type: ignore[union-attr]
        assert titles["Zakupy"] == 12

        created = await session.call_tool("vikunja_create_task", {"project_id": 12, "title": "Mleko"})
        assert not created.isError

        no_fixture = await session.call_tool("actual_delete_transaction", {"transaction_id": "tx-1"})
        assert json.loads(no_fixture.content[0].text) == {"message": "ok"}  # type: ignore[union-attr]


def test_stub_imports_no_application_code():
    source = STUB.read_text(encoding="utf-8")
    assert "from src" not in source and "import src" not in source
    assert "httpx" not in source and "redis" not in source


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_graders_and_summary_pass_their_own_tests():
    result = subprocess.run(
        ["node", "--test", str(EVAL_DIR)], capture_output=True, text=True, cwd=EVAL_DIR, check=False
    )
    assert result.returncode == 0, result.stdout + result.stderr
