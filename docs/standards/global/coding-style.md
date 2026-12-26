## Coding Style

### Naming Consistency
Enforced by: review

Follow established naming patterns for variables, functions, classes, and files throughout the project.

### Automatic Formatting
Enforced by: lint (Prettier, ruff format)

Use automated tools to enforce consistent indentation, spacing, and line breaks.

### Descriptive Names
Enforced by: review

Choose names that clearly communicate intent; avoid cryptic abbreviations or single-letter identifiers outside tight loops.

### Focused Functions
Enforced by: review

Write functions that do one thing well; smaller functions are easier to read, test, and maintain.

### Uniform Indentation
Enforced by: lint (Prettier, ruff format)

Standardize on spaces or tabs and enforce with editor/linter settings.

### No Dead Code
Enforced by: lint (ruff F401, ERA001), script (knip)

Remove unused imports, commented-out blocks, and orphaned functions instead of leaving them behind.

### No Backward Compatibility Unless Required
Enforced by: review

Avoid extra code paths for backward compatibility unless explicitly needed.

### DRY, from the Third Copy (WET)
Enforced by: review

Two copies of the same logic are fine; extract a shared function or module when a third appears.

## Project-Specific Formatting

Indentation, encoding, final newline and trailing whitespace: [formatting.md](formatting.md).
