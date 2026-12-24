## Models

### Clear Naming
Enforced by: review

Use singular names for models and plural for tables (or follow framework conventions).

### Timestamps
Enforced by: test (src/tests/architecture/test_models.py)

Include created and updated timestamps for auditing and debugging.

### Database Constraints
Enforced by: review

Enforce data rules at the database level (NOT NULL, UNIQUE, foreign keys).

### Appropriate Types
Enforced by: review

Choose data types that match purpose and size requirements.

### Index Foreign Keys
Enforced by: test (src/tests/architecture/test_models.py)

Index foreign key columns and frequently queried fields.

### Multi-Layer Validation
Enforced by: review

Validate at both model and database levels for defense in depth.

### Clear Relationships
Enforced by: review

Define relationships with appropriate cascade behaviors and naming.

### Practical Normalization
Enforced by: review

Balance normalization with query performance needs.

## Project ORM Patterns

### `Mapped[]` for All ORM Columns
Enforced by: test (src/tests/architecture/test_modules.py)

Every ORM column uses `Mapped[T]` + `mapped_column()`. Never use bare `Column()`. Required for MyPy + SQLAlchemy plugin.

```python
# Correct
id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, server_default=text('uuid_generate_v4()'), init=False)
email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)

# Wrong
id = Column(PG_UUID(as_uuid=True), primary_key=True)
```

### Single UUID Primary Key
Enforced by: test (src/tests/architecture/test_models.py), for the single UUID `id` column and its `text('uuid_generate_v4()')` server default. `make check` runs it.

Every model has a single UUID primary key `id`. Its server default is the SQL expression `text('uuid_generate_v4()')`, never `gen_random_uuid()` and never a plain string. The migration sets the same default on the table. Source: `docs/backend/ARCHITECTURE.md`.

### TimestampMixin for All Models
Enforced by: test (src/tests/architecture/test_models.py)

All models inherit from `BaseModel` which provides `created_at` and `updated_at` via `TimestampMixin`. Timestamp columns use `init=False`.

### Mixins Subclass `MappedAsDataclass`
Enforced by: review

`Base` is a `MappedAsDataclass`, so every mixin or superclass that declares mapped attributes (like `TimestampMixin`) must subclass `MappedAsDataclass` too. Otherwise SQLAlchemy 2.0 warns and 2.1 raises; pytest turns that `SADeprecationWarning` into an error ([quality gate](../global/quality-gate.md)).

### snake_case for All Python Files, Fixed Service Module Names
Enforced by: lint (ruff N999)

Service domains have fixed internal filenames: `router.py`, `service.py`, `repository.py`, `schemas.py`, `models.py`, `dependencies.py`. 100% snake_case confirmed across all Python files.
