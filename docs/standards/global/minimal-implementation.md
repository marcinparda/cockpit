## Minimal Implementation

### Build What You Need
Enforced by: review

Create only methods, classes, and functions that will actually be called.

### Clear Purpose
Enforced by: review

Every method should either be called or improve code readability; nothing else.

### Delete Exploration Artifacts
Enforced by: script (knip)

Remove helper methods and utilities created during development that ended up unused.

### No Future Stubs
Enforced by: lint (@typescript-eslint/no-empty-function)

Avoid empty methods, placeholder functions, or interfaces "for future extensibility".

### No Speculative Abstractions
Enforced by: review

Skip factories, strategies, or adapters unless there's an immediate need.

### Review Before Commit
Enforced by: review

Verify all new methods have callers or serve a clear readability purpose before completing a task.

### Unused Code Is Debt
Enforced by: script (knip)

Remove dead code promptly; it confuses readers and adds maintenance burden.
