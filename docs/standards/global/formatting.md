## Global Formatting Standards

### 2-Space Indentation
Enforced by: lint (Prettier, ruff format)

All files use 2-space indent with spaces (not tabs), except Python: 4 spaces, set by `ruff format` ([python.md](../backend/python.md#ruff-formats-and-lints)). Source: `cockpit-app/.editorconfig`, `cockpit-app/.prettierrc`.

### Formatters Decide
Enforced by: script (make check)

Prettier (`cockpit-app`) and ruff (`cockpit-api`) format the code; the [quality gate](quality-gate.md) applies them to each edited file and checks them on push and in CI.

### UTF-8 Encoding
Enforced by: script (scripts/standards-checks/editorconfig.sh)

All files encoded in UTF-8. Source: `cockpit-app/.editorconfig`.

### Final Newline Required
Enforced by: script (scripts/standards-checks/editorconfig.sh)

All files must end with a newline character. Source: `cockpit-app/.editorconfig` insert_final_newline = true.

### No Trailing Whitespace
Enforced by: script (scripts/standards-checks/editorconfig.sh)

Trim trailing whitespace from all lines. Exception: Markdown files (`.md`) preserve trailing whitespace. Source: `cockpit-app/.editorconfig`.
