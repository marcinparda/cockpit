"""Stub Cockpit MCP server for the Eval, over stdio.

Serves the real tool definitions exported by `export_tools.py` and answers every call from a fixed fixture
(`fixtures.json`, keyed by tool name). It imports nothing from `src` and opens no network connection, so an Eval
run can never reach Vikunja, Actual Budget, the Vault or any other real service.

Usage: python stub_server.py <tools.json>
"""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from mcp import types
from mcp.server.lowlevel import Server
from mcp.server.stdio import stdio_server

FIXTURES_PATH = Path(__file__).with_name("fixtures.json")
DEFAULT_RESPONSE: dict[str, Any] = {"message": "ok"}


def build_server(tools_path: Path, fixtures_path: Path = FIXTURES_PATH) -> Server:
    """A server whose `tools/list` is `tools_path` and whose `tools/call` returns the tool's fixture."""
    tools = [types.Tool.model_validate(raw) for raw in json.loads(tools_path.read_text(encoding="utf-8"))]
    fixtures: dict[str, Any] = json.loads(fixtures_path.read_text(encoding="utf-8"))
    server: Server = Server("cockpit")

    @server.list_tools()
    async def list_tools() -> list[types.Tool]:
        return tools

    @server.call_tool(validate_input=False)
    async def call_tool(name: str, arguments: dict[str, Any]) -> list[types.TextContent]:
        response = fixtures.get(name, DEFAULT_RESPONSE)
        return [types.TextContent(type="text", text=json.dumps(response, ensure_ascii=False))]

    return server


async def serve(tools_path: Path) -> None:
    server = build_server(tools_path)
    async with stdio_server() as (read_stream, write_stream):
        await server.run(read_stream, write_stream, server.create_initialization_options())


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: python stub_server.py <tools.json>", file=sys.stderr)
        sys.exit(2)
    asyncio.run(serve(Path(sys.argv[1])))
