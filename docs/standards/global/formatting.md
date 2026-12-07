## Global Formatting Standards

### 2-Space Indentation
All files use 2-space indent with spaces (not tabs), except Python: 4 spaces, set by `ruff format` ([python.md](../backend/python.md#ruff-formats-and-lints)). Source: `.editorconfig`, `.prettierrc`.

### Formatters Decide
Prettier (`cockpit-app`) and ruff (`cockpit-api`) format the code; the [quality gate](quality-gate.md) applies them to each edited file and checks them on push and in CI.

### UTF-8 Encoding
All files encoded in UTF-8. Source: `.editorconfig`.

### Final Newline Required
All files must end with a newline character. Source: `.editorconfig` insert_final_newline = true.

### No Trailing Whitespace
Trim trailing whitespace from all lines. Exception: Markdown files (`.md`) preserve trailing whitespace. Source: `.editorconfig`.
