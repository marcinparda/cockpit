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

### DRY, Within One Use Case
Enforced by: review

Share code when its callers have the same business goal and the same actors, so a change for one should reach the others: a button that must look the same to the user in two apps. The number of copies doesn't decide.

Keep separate copies when the use cases differ, even if the code looks alike: one workflow collects tickets for triage, another collects them to find conflicts. Sharing there means a change to one can break the other.

## Project-Specific Formatting

Indentation, encoding, final newline and trailing whitespace: [formatting.md](formatting.md).
