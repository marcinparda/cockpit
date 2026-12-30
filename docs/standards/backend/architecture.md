## Backend Architecture Standards

### Strict 3-Layer Service Structure
Enforced by: lint (import-linter contracts in cockpit-api/pyproject.toml)

Every service domain follows: `router.py` (HTTP/FastAPI decorators) → `service.py` (business logic, raises HTTPException) → `repository.py` (async SQLAlchemy queries). Routers call service only; services call repository only. No cross-layer skipping. `make check-api` runs import-linter; the contracts are in `[tool.importlinter]` in `cockpit-api/pyproject.toml` and cover every service package (and subpackage) that has a `router`, `service` or `repository` module.

```
users/
├── router.py     # calls service.*
├── service.py    # calls repository.*
├── repository.py # DB queries only
├── models.py
└── schemas.py
```

### Import Service Module, Not Individual Functions
Enforced by: test (src/tests/architecture/test_modules.py)

When calling across layers, import the module itself.

```python
# Correct
from src.services.authentication.sessions import service
await service.login_user(...)

# Wrong
from src.services.authentication.sessions.service import login_user
```

### `require_permission` on All Business Endpoints
Enforced by: test (src/tests/architecture/test_routes.py)

All business endpoints use the `require_permission` dependency injected into the route handler; admin-only endpoints may use `require_admin_role` instead. Only auth, self-service (`.../me`, `passwords/change`), protocol routes outside `/api/v1` and the session-only reads of [ADR 0018](../../adr/0018-listening-needs-only-a-session.md) are exempt: the list is in [`docs/backend/ARCHITECTURE.md`](../../backend/ARCHITECTURE.md#permission-protected-endpoints).

```python
@router.get("/notes")
async def list_notes(
    _: User = Depends(require_permission(Features.BRAIN, Actions.READ))
):
```

### MCP Tools and Resources Declare a Permission
Enforced by: test (src/tests/mcp/test_permissions.py)

Every MCP tool and resource declares exactly one (`Feature`, `Action`) with `@requires` / `@requires_resource` (`src/services/mcp/permissions.py`), directly under `@mcp.tool` / `@mcp.resource`. Choose the action from what the tool does (`read`, `create`, `update`, `delete`). A test fails when one is missing. Source: `docs/backend/MCP_SERVER.md`.

```python
@mcp.tool(annotations=READ)
@requires(Features.ACTUAL, Actions.READ)
async def actual_list_accounts() -> Any: ...
```

### `Depends()` for DB Sessions and Auth
Enforced by: test (src/tests/architecture/test_routes.py)

Database sessions and authentication always injected via `Depends()`. Never manually instantiated in endpoint bodies: the test fails when a router calls `get_db`, `async_session_maker`, `get_current_user`, `require_admin_role` or `require_permission` anywhere but inside `Depends(...)`.

```python
async def list_users(
    db: AsyncSession = Depends(get_db),
    _current_user: User = Depends(get_current_user)
):
```

### `async def` for All Service, Repository, and Router Functions
Enforced by: test (src/tests/architecture/test_routes.py), review (private helpers have no I/O)

All three layers are fully async: every public top-level function in a `router`, `service` or `repository` module (or `*_service`/`*_repository`) is `async def`. Private helpers (`_name`) with no I/O may be plain `def`. Pure logic that other modules call lives in its own module next to the layers, e.g. `authentication/passwords/hashing.py`, `authentication/passwords/rules.py`, `authentication/tokens/jwt_codec.py`, `habits/streaks.py`.

Sync file I/O (reading, writing, removing or checking files on disk) runs off the event loop: a service calls it through `await asyncio.to_thread(...)`, e.g. `brain/service.py` and `meeple/service.py` with `meeple/storage.py`.

### New Feature Database Workflow
Enforced by: review

(1) Create model, (2) add to `Features` enum, (3) `alembic revision --autogenerate`, (4) add feature-action pairs to permissions migration, (5) apply migration.
