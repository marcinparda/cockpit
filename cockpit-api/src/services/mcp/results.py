"""Tool results shared across the MCP server."""

from mcp.types import CallToolResult, TextContent


def error_result(code: str, message: str, details: dict[str, object] | None = None) -> CallToolResult:
    """An `isError` tool result in the `{"error": {code, message, details}}` shape brain tool errors use, message as text."""
    return CallToolResult(
        content=[TextContent(type="text", text=message)],
        structuredContent={"error": {"code": code, "message": message, "details": details or {}}},
        isError=True,
    )
