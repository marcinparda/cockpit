## Python Language Standards

### Python 3.12 Minimum
Enforced by: review

`requires-python = >=3.12,<4.0` (the upper bound lets Poetry resolve `rsa` 4.9.x, which ships wheels). Source: `pyproject.toml`, `Dockerfile`.

### Full Type Hints on All Function Signatures
Enforced by: lint (mypy disallow_untyped_defs, disallow_incomplete_defs)

All parameters and return types annotated (tests may skip annotations, see the MyPy section below). Use `Optional[T]` (legacy) or `T | None` (3.10+ style) — both coexist but type hints are universal.

```python
async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
async def list_notes(path: str, filter: str | None) -> list[NoteMeta]:
```

### Avoid `Any`
Enforced by: review

Don't annotate with `Any` when a real type exists. Order of preference:

1. A concrete type, `Protocol`, or `TypedDict`.
2. `object` for "anything, but I only pass it through / narrow it with `isinstance`" (mypy then forces the narrowing).
3. A shared recursive alias for JSON-shaped data: `JsonValue` / `JsonMap` in `src/services/brain/json_types.py` (frontmatter values, error details, tool payloads). Use `as_json_list(...)` to put a `list[str]` into a `JsonValue` (lists are invariant).
4. `Any` only when genuinely unavoidable (untyped third-party API, framework that derives schemas from annotations). Then add a comment on that line or on the alias saying **why**, e.g. `JsonPayload = Any` with its reason in `json_types.py`. An unexplained `Any` is a review finding.

```python
def parse_properties(fm_text: str) -> JsonMap: ...
data: object = YAML(typ="safe").load(text)  # ruamel is untyped; narrowed with isinstance below
```

### MyPy Strict Optional, Enforced in CI
Enforced by: lint (mypy strict_optional)

`strict_optional = true`, `disallow_untyped_defs`, `disallow_incomplete_defs` (switched off for `src.tests.*`), `warn_unused_ignores`, `warn_redundant_casts`, `warn_unreachable`, `show_error_codes`. SQLAlchemy plugin required: `sqlalchemy.ext.mypy.plugin`. Source: `pyproject.toml [tool.mypy]`.

`poetry run mypy src` (or `make typecheck` in `cockpit-api/`) checks app code and tests. It is part of `make check-api`, so a type error blocks a push and a PR like a failing test ([quality gate](../global/quality-gate.md)).

- **Tests** (`src.tests.*` override, `check_untyped_defs = true`): test functions and fixtures may stay unannotated, and mypy still checks their bodies (calls, attributes, `Optional` narrowing), the same as annotated code. To assert on a JSON-shaped result (`JsonMap`/`JsonValue`), pass it through `untyped_json(...)` from `src/tests/json_results.py`: it returns the value as `Any` (reason in its docstring), while the service call that produced it stays checked. For example, `r = untyped_json(await service.query_notes(...))`. Narrow other `Optional` results with `assert x is not None`. Build pydantic models from raw input with `Model.model_validate({...})` when the test is about parsing. An annotated `yield` fixture returns `AsyncIterator[T]` / `Iterator[T]`, not `T`.
- **Untyped libraries**: add the `types-*` stub package as a dev dependency when one exists. Otherwise add a `[[tool.mypy.overrides]]` with `ignore_missing_imports = true` and a comment naming the library. Source: `pyproject.toml [[tool.mypy.overrides]]`.
- **Framework typing gaps**: when a library's stubs are wrong (e.g. redis-py types JSON commands as sync on the asyncio client), `cast(...)` to the real type and say why in a comment.
- **`# type: ignore`**: always name the code and say why on the same line or the line above, e.g. `# type: ignore[return-value]  # upsert RETURNING always yields one row`. A bare ignore fails `make check` (ruff `PGH003`); `warn_unused_ignores` fails ignores that no longer suppress anything.

### Ruff Formats and Lints
Enforced by: lint (ruff format, ruff check), script (lint-ignores)

ruff is the formatter (`ruff format`, double quotes, 4-space indent, line length 120) and the linter (`ruff check`: ruff's default rule set plus import sorting `I`, blind `except` `BLE`, `TRY002`/`TRY400`, commented-out code `ERA001`, `SIM115`, SQL built from strings `S608`/`S602`, `# type: ignore` and `# noqa` hygiene `PGH003`/`PGH004`/`RUF100`, module names `N999`, `PIE790`). Source: `pyproject.toml [tool.ruff]`. FastAPI's `Depends`/`Query` and `require_permission` count as immutable calls for B008, so dependencies stay argument defaults. The [quality gate](../global/quality-gate.md) runs both checks and lists the fix commands.

- A deliberate catch-all `except Exception` logs the traceback (`logger.exception`, or `exc_info=True` on a warning) or re-raises with `from e`; otherwise catch the exceptions the code can actually raise.
- No per-file ignores for existing code. A `# noqa` names the code and says why, like `# type: ignore`.
- Deployed migrations (`alembic/versions/`) are not changed after deployment ([migrations.md](migrations.md)): their catch-alls keep `except Exception` with `# noqa: BLE001  # deployed migration, kept as written`, and their SQL built from f-strings keeps `# noqa: S608` with the same reason.
- Inside an `except` block, `logger.exception("message")` already logs the exception: don't pass it again (`TRY401`).

### Poetry for Dependency Management
Enforced by: review

Dependencies managed with Poetry (`pyproject.toml` + `poetry.lock`). Source: `pyproject.toml`, `Dockerfile`.

### `pydantic-settings BaseSettings` for App Config
Enforced by: test (src/tests/architecture/test_modules.py)

Application config uses `pydantic_settings.BaseSettings` with `UPPER_SNAKE_CASE` field names. Module-level `settings` singleton exported for import throughout.

```python
class Settings(BaseSettings):
    POSTGRES_USER: str
    JWT_SECRET_KEY: str = '...'
settings = Settings(POSTGRES_USER=os.getenv('DB_USER'), ...)
```

### Pydantic v2 for Schemas, SQLAlchemy BaseModel for ORM
Enforced by: review

`schemas.py` files use `pydantic.BaseModel` with v2 patterns (`model_config`, `@field_validator` + `@classmethod`, `model_validate`). ORM models inherit from `src.common.models.BaseModel`. Never mix the two. Configure a schema with `model_config = ConfigDict(...)`, never a nested `class Config:`: pytest turns `PydanticDeprecatedSince20` into an error ([quality gate](../global/quality-gate.md)).

```python
class UserCreate(UserBase):  # pydantic
    @field_validator('password')
    @classmethod
    def validate_password(cls, v): ...

class User(BaseModel):  # src.common.models.BaseModel (SQLAlchemy)
    ...
SimpleUserResponse.model_validate(user, from_attributes=True)
```
