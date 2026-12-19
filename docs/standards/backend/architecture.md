## Backend Architecture Standards

### Strict 3-Layer Service Structure
Enforced by: lint (import-linter contracts in cockpit-api/pyproject.toml)

Every service domain follows: `router.py` (HTTP/FastAPI decorators) → `service.py` (business logic, raises HTTPException) → `repository.py` (async SQLAlchemy queries). Routers call service only; services call repository only. No cross-layer skipping. `make check-api` runs import-linter (`[tool.importlinter]` in `cockpit-api/pyproject.toml`): the `router > service > repository` layers contract per service package, and forbidden imports (routers import no repository, repositories import no `fastapi`, schemas import no ORM models). A new service package is added to the layers contract's `containers`.

```
users/
├── router.py     # calls service.*
├── service.py    # calls repository.*
├── repository.py # DB queries only
├── models.py
└── schemas.py
```

### Import Service Module, Not Individual Functions
Enforced by: review

When calling across layers, import the module itself.

```python
# Correct
from src.services.authentication.sessions import service
await service.login_user(...)

# Wrong
from src.services.authentication.sessions.service import login_user
```

### `require_permission` on All Business Endpoints
Enforced by: audit

All business endpoints use the `require_permission` dependency injected into the route handler. Source: `docs/backend/ARCHITECTURE.md`.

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
Enforced by: review

Database sessions and authentication always injected via `Depends()`. Never manually instantiated in endpoint bodies.

```python
async def list_users(
    db: AsyncSession = Depends(get_db),
    _current_user: User = Depends(get_current_user)
):
```

### `async def` for All Service, Repository, and Router Functions
Enforced by: review

All three layers are fully async. Private helpers with no I/O may be plain `def`.

### New Feature Database Workflow
Enforced by: review

(1) Create model, (2) add to `Features` enum, (3) `alembic revision --autogenerate`, (4) add feature-action pairs to permissions migration, (5) apply migration.
