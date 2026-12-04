# MCP database introspection tools

The Cockpit MCP server does not offer tools that list database tables or show table schemas.

## Why this is out of scope

Database structure is a development concern, and development happens in Claude Code on the local machine. From there an agent can check the schema directly: it can read the SQLModel models in `cockpit-api/src`, read the migrations, or query the database itself. That is quicker and more complete than going through MCP.

The MCP server is meant for personal-agent features (Vikunja, Actual Budget, brain notes) used from Claude clients that have no repo or shell. Exposing database internals there adds code to maintain and a larger attack surface, and it helps no real workflow.

## Prior requests

- #100: "feat(mcp): tools to list DB tables and table schema"
