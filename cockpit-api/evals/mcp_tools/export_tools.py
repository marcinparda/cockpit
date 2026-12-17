"""Export the real Cockpit MCP server's tool definitions (name, description, input schema) as JSON.

The Eval's stub server serves this file, so every `make eval` run grades the current tool descriptions.
Read-only: it lists the registered tools and never calls one.

Usage: python -m evals.mcp_tools.export_tools <output.json>
"""

import asyncio
import json
import sys
from pathlib import Path

from src.services.brain.json_types import JsonMap


async def export_tools() -> list[JsonMap]:
    """The real server's tool list, one `{name, description, inputSchema, annotations}` dict per tool."""
    # Imported here so `main`'s usage error does not load the whole server (settings, Langfuse) first.
    from src.services.mcp.server import mcp

    tools = await mcp.list_tools()
    return [tool.model_dump(mode="json", exclude_none=True, exclude={"outputSchema"}) for tool in tools]


def main(argv: list[str]) -> int:
    """Write the export to `argv[1]`. Exit code 0 on success, 2 on a usage error."""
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
