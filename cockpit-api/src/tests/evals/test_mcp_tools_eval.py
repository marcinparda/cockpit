"""The MCP tool-selection Eval's moving parts: the tool export, the stub server, and the JS Graders' own tests."""

import ast
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.types import CallToolResult, TextContent

from evals.mcp_tools.export_tools import export_tools, main
from src.services.mcp.server import mcp
from src.tests.json_results import untyped_json

EVAL_DIR = Path(__file__).resolve().parents[3] / "evals" / "mcp_tools"
STUB = EVAL_DIR / "stub_server.py"


def answer(result: CallToolResult):
    """The JSON a stub tool call answered."""
    content = result.content[0]
    assert isinstance(content, TextContent)
    return untyped_json(json.loads(content.text))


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


async def test_export_reflects_the_servers_current_tools():
    @mcp.tool(description="CHANGED DESCRIPTION")
    def eval_throwaway_tool() -> str:
        return "x"

    try:
        exported_tools = await export_tools()
    finally:
        mcp.remove_tool("eval_throwaway_tool")

    by_name = {t["name"]: t for t in exported_tools}
    assert by_name["eval_throwaway_tool"]["description"] == "CHANGED DESCRIPTION"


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
        titles = {p["title"]: p["id"] for p in answer(projects)}
        assert titles["Zakupy"] == 12

        created = await session.call_tool("vikunja_create_task", {"project_id": 12, "title": "Mleko"})
        assert not created.isError

        no_fixture = await session.call_tool("actual_delete_transaction", {"transaction_id": "tx-1"})
        assert answer(no_fixture) == {"message": "ok"}


def test_stub_imports_no_application_code_or_network_client():
    imported = {
        (alias.name if isinstance(node, ast.Import) else node.module or "").split(".")[0]
        for node in ast.walk(ast.parse(STUB.read_text(encoding="utf-8")))
        if isinstance(node, ast.Import | ast.ImportFrom)
        for alias in node.names
    }
    assert imported <= {"asyncio", "json", "sys", "pathlib", "typing", "mcp"}


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_graders_and_summary_pass_their_own_tests():
    result = subprocess.run(
        ["node", "--test", *map(str, sorted(EVAL_DIR.glob("*.test.js")))],
        capture_output=True,
        text=True,
        cwd=EVAL_DIR,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
