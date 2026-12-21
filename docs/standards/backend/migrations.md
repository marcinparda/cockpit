## Database Migrations

### Reversible
Enforced by: test (src/tests/architecture/test_migrations.py)

Always implement rollback methods for safe migration reversals. `downgrade()` must do something: a migration that cannot be reversed raises `NotImplementedError` with the reason; a bare `pass` fails the architecture test. Migrations deployed with an empty `downgrade()` before this rule are listed in `GRANDFATHERED` in the test and stay unchanged (Version Control below).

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

### Generated Revision IDs
Enforced by: review

Create migrations with `make api-migration m="..."` so Alembic picks a random revision ID; never hand-pick one (sequential-looking IDs like `a7b8c9d0e1f2` collide with existing ones). Each new migration's `down_revision` is the current head (`alembic heads`). `src/tests/migrations/test_revision_graph.py` fails on a duplicate ID or a second head, which would otherwise only surface when a stack boots (`alembic upgrade head`).
