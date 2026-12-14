## Database Migrations

### Reversible
Always implement rollback methods for safe migration reversals.

### Small and Focused
Keep each migration to a single logical change.

### Zero-Downtime Awareness
Consider deployment order and backward compatibility for high-availability systems.

### Separate Schema and Data
Keep schema changes separate from data migrations for safer rollbacks.

### Careful Indexing
Create indexes on large tables carefully, using concurrent options when available.

### Descriptive Names
Use names that indicate what the migration does.

### Version Control
Commit migrations; never modify existing ones after deployment.

### Generated Revision IDs
Create migrations with `make api-migration m="..."` so Alembic picks a random revision ID; never hand-pick one (sequential-looking IDs like `a7b8c9d0e1f2` collide with existing ones). Each new migration's `down_revision` is the current head (`alembic heads`). `src/tests/migrations/test_revision_graph.py` fails on a duplicate ID or a second head, which would otherwise only surface when a stack boots (`alembic upgrade head`).
