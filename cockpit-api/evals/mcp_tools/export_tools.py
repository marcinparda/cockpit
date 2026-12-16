"""Export the real Cockpit MCP server's tool definitions (name, description, input schema) as JSON.

The Eval's stub server serves this file, so every `make eval` run grades the current tool descriptions.
Read-only: it lists the registered tools and never calls one.

Usage: python -m evals.mcp_tools.export_tools <output.json>
"""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any


async def export_tools() -> list[dict[str, Any]]:
    """The real server's tool list, one `{name, description, inputSchema, annotations}` dict per tool."""
    from src.services.mcp.server import mcp

    tools = await mcp.list_tools()
    return [tool.model_dump(mode="json", exclude_none=True, exclude={"outputSchema"}) for tool in tools]


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("usage: python -m evals.mcp_tools.export_tools <output.json>", file=sys.stderr)
        return 2
    tools = asyncio.run(export_tools())
    output = Path(argv[1])
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(tools, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Exported {len(tools)} tool definitions to {output}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
