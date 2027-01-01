## Database Migrations

### Reversible
Enforced by: test (src/tests/architecture/test_migrations.py)

Always implement rollback methods for safe migration reversals. `downgrade()` must do something: a migration that cannot be reversed raises `NotImplementedError` with the reason; a bare `pass` fails the architecture test. The one exception is a revision that only merges heads (several parents and an empty `upgrade()`): it has nothing to reverse. Migrations deployed with an empty `downgrade()` before this rule are listed in `GRANDFATHERED` in the test and stay unchanged (Version Control below).

### Small and Focused
Enforced by: review

Keep each migration to a single logical change.

### Zero-Downtime Awareness
Enforced by: review

Consider deployment order and backward compatibility for high-availability systems.

### Separate Schema and Data
Enforced by: review

Keep schema changes separate from data migrations for safer rollbacks.

### Careful Indexing
Enforced by: review

Create indexes on large tables carefully, using concurrent options when available.

### Descriptive Names
Enforced by: review

Use names that indicate what the migration does.

### Version Control
Enforced by: script (migrations-unchanged)

Commit migrations; never modify existing ones after deployment.

### App Imports in Migrations Keep Resolving
Enforced by: test (src/tests/architecture/test_migrations.py)

Some deployed migrations import app code (`from src.… import …`). Since they are never changed, moving or renaming that code must leave the old import working: keep a re-export at the old path, with a docstring naming the migration that needs it. Example: `src/services/authentication/passwords/service.py` re-exports `hash_password` for `a1b2c3d4e5f6`. Re-exports like this are the only sync public names a layer module may hold. A failing import is not always loud: `a1b2c3d4e5f6` falls back to storing passwords as given.

### Generated Revision IDs
Enforced by: review

Create migrations with `make api-migration m="..."` so Alembic picks a random revision ID; never hand-pick one (sequential-looking IDs like `a7b8c9d0e1f2` collide with existing ones). Each new migration's `down_revision` is the current head (`alembic heads`). `src/tests/migrations/test_revision_graph.py` fails on a duplicate ID or a second head, which would otherwise only surface when a stack boots (`alembic upgrade head`).

### Two Heads on Master
Enforced by: test (src/tests/migrations/test_revision_graph.py)

Two PRs that each add a migration on the same parent both pass their own checks, and master gets two heads when the second one merges. The resolve-conflicts run (`docs/agents/resolve-conflicts.md`) catches this: an open PR that would leave master with a second head is due even when it merges cleanly. It merges master in, points the PR's own migration at the new head, passes `make check` and pushes; it never edits a migration already on master. Without the run, update the branch from master when another migration landed since the checks ran. When master already has two heads, join them with `alembic merge -m "..." <head> <head>`; never edit the `down_revision` of a migration on master. To downgrade past a merge, name the target revision (`alembic downgrade <revision>`): `-1`, which `make api-downgrade` uses, is ambiguous there and fails.
