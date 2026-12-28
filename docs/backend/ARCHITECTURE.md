# Architecture

> If you need info about overall architecture, DB design, permissions, or import conventions — read this file.

## Overall Architecture

**Modular monolith** — single deployable unit, code split into independent service modules under `src/services/`.

**Layered architecture per service** — each service module follows a strict 3-layer structure:

| File | Layer | Responsibility |
|------|-------|---------------|
| `router.py` | Transport | FastAPI routes, request/response parsing, HTTP status codes, dependency injection |
| `service.py` | Business logic | Orchestrates use cases, calls repository, enforces business rules |
| `repository.py` | Data access | Raw DB queries via SQLAlchemy, no business logic |

Supporting files per service: `models.py` (ORM), `schemas.py` (Pydantic), `__init__.py`.

**Rule:** routers call service functions only; service functions call repository functions only. No cross-layer skipping.

Example service layout (`src/services/users/`):
```
users/
├── router.py      # GET/POST /users — calls service.*
├── service.py     # onboard_new_user, get_user_by_id, ... — calls repository.*
├── repository.py  # DB queries
├── models.py      # User ORM model
└── schemas.py     # UserCreate, UserSchema, ...
```

## Service Exceptions

Some services intentionally deviate from the standard 3-layer structure:

| Service | Deviation | Reason |
|---------|-----------|--------|
| `brain/` | No `repository.py`, no `models.py`. Has `search.py` instead. | File-based storage (markdown files), no DB entities. |
| `vikunja/` | No `service.py`, no `repository.py`, no `models.py`. Has `client.py` instead. | External API proxy only — all data lives in Vikunja, not local DB. |
| `actual/` | No `router.py`, no `repository.py`, no `models.py`. Has `client.py` (HTTP client + budget path) and `service.py` (payee lookup-or-create). | Actual Budget proxy used only by the MCP budget tools; all data lives in Actual. |
| `health/` | No `repository.py`, no `models.py`. | Health checks only, no DB entities. |
| `mcp/` | Flat `tools/` and `resources/` structure, no layers. | MCP protocol wrapper — calls other services' modules directly. |
| `redis_store/` | No `models.py`. Has `repository.py` + `service.py` (Redis, not SQLAlchemy). | Redis-backed store, no ORM entities. |
| `dashboard/` | `Tile` uses its string `key` as primary key; `FavoriteTile` has a composite (`user_id`, `tile_key`) key. | Tile keys are stable identifiers, used as keys of the `TILE_URLS` setting. |
| `authentication/` | Top-level aggregator module with sub-modules (`sessions/`, `tokens/`, `passwords/`). Each sub-module follows the 3-layer structure. | Split to keep auth concerns separate. |

## Database Design

- **Primary Keys**: Every model has a single UUID primary key `id` whose server default is the SQL expression `text("uuid_generate_v4()")` (`src/tests/architecture/test_models.py` checks both, as part of `make check`)
- **Timestamps**: All models inherit from `BaseModel` which provides `created_at` and `updated_at` fields
- **Relationships**: Proper SQLAlchemy relationships with cascade delete where appropriate
- **Async Operations**: Fully async database operations using SQLAlchemy's async engine
- **Use Mapped for every column**: Every ORM column and relationship attribute **must** use `Mapped[T]` + `mapped_column()`. Never use bare `Column()` without a `Mapped` annotation. This is required for mypy (via `sqlalchemy.ext.mypy.plugin`) to type-check models correctly.

  ```python
  # CORRECT
  id: Mapped[UUID] = mapped_column(PG_UUID(as_uuid=True), primary_key=True, ...)
  name: Mapped[str] = mapped_column(String(50), nullable=False)
  description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, default=None)

  # WRONG — mypy cannot infer types, will error
  id = Column(PG_UUID(as_uuid=True), primary_key=True)
  name = Column(String(50), nullable=False)
  ```

## Database Changes

When adding new features:

1. Create the database model in the appropriate service submodule (e.g., `src/services/habits/models.py`)
2. Add the feature to `Features` enum in `src/services/authorization/permissions/enums.py`
3. Create migration: `alembic revision --autogenerate -m "add_new_feature"`
4. Update permissions by adding feature-action pairs to the permissions migration
5. Apply migration: `alembic upgrade head`

## Dashboard Tiles

The `dashboard` service owns the Dashboard's Tile catalog and each User's Favorite tiles (terms in [`CONTEXT.md`](../../CONTEXT.md)). No MCP tool or resource exposes them.

- **`tiles`** — seeded and changed only by Alembic migrations (no CRUD endpoints): `id` (UUID primary key), `key` (unique, the identifier the API and `TILE_URLS` use), `name`, `description`, `icon` (lucide icon name), `sort_order` (catalog order), `permission_id` (nullable FK: the User must hold that Permission), `required_role_id` (nullable FK: the User must hold that Role, e.g. Admin). Both null: visible to every User holding `dashboard` + `read`. Visibility checks the User's own `user_permissions` rows and `role_id`; there is no Admin bypass.
- **`favorite_tiles`** — `id` (UUID primary key), unique (`user_id`, `tile_key`), both FKs `ON DELETE CASCADE`, so removing a Tile in a migration removes its favorites. Rows survive lost access: the Tile is hidden and comes back as a favorite when access returns.
- **URLs** are not in the DB (dev and prod share migrations). `tile_urls.tile_url(key)` reads the typed `TILE_URLS: dict[str, str]` setting (Tile key → URL). Defaults in `src/core/config.py` are the dev URLs; prod sets the whole map as a JSON `-e TILE_URLS=...` line in `deployment-scripts/deploy-api.sh`.
- **Adding a Tile** is one PR: a data migration inserting the row, a `TILE_URLS` entry with its dev default, the same entry in the prod JSON in `deploy-api.sh`, and the icon in the Dashboard's `tileIcon.ts` if it is new. `src/tests/dashboard/test_seed.py` fails if a seeded Tile has no URL setting.

| Endpoint | Returns |
|---|---|
| `GET /api/v1/dashboard/tiles` | Tiles visible to the caller, `{ key, name, description, icon, url, sort_order, is_favorite }`, Favorite tiles first, then `sort_order` |
| `PUT /api/v1/dashboard/tiles/{key}/favorite` | 204; idempotent |
| `DELETE /api/v1/dashboard/tiles/{key}/favorite` | 204; idempotent |

Listing needs `dashboard` + `read`; PUT and DELETE need `dashboard` + `update` (403 otherwise). Migration `0a1044a7269d` granted both to every existing User (Admins all four actions), and creating a User (`POST /api/v1/users`) grants them too; an admin can revoke them like any other permission. PUT and DELETE return 404 for an unknown Tile and for one not visible to the caller; all three return 401 without a session.

## Permission-Protected Endpoints

Every business endpoint depends on `require_permission`; admin-only endpoints (`/api/v1/users/*`, `/api/v1/authorization/roles/`, `/api/v1/authorization/permissions`) use `require_admin_role` instead. `src/tests/architecture/test_routes.py` fails on a route with neither. The test exempts only:

- **auth routes**: sign-in, sign-out, magic link and token refresh under `/api/v1/authentication/`, and the self-service routes on the caller's own account (`sessions/me`, `passwords/change`, `authorization/roles/me`, `authorization/user-permissions/me`);
- **session-only reads** that [ADR 0016](../adr/0016-listening-needs-only-a-session.md) allows: `GET` of the Meeple Narrator's games and recordings' audio (`SESSION_ONLY_ROUTES` in the test);
- **routes outside `/api/v1`**, fixed by their protocol or deployment: `/`, `/health*`, `/oauth/*`, `/.well-known/*`. The docs routes and the `/mcp` mount are not `APIRoute`s, so the test skips them (MCP tools carry their own permission, see [MCP_SERVER.md](MCP_SERVER.md)).

Example usage:

```python
from src.services.authorization.permissions.dependencies import require_permission
from src.services.authorization.permissions.enums import Actions, Features

@router.get("/protected-endpoint")
async def protected_endpoint(
    current_user: User = Depends(require_permission(Features.HABITS, Actions.READ))
):
    # Endpoint logic here
```

## Imports

When importing service/repository modules:

- Correct: `from src.services.authentication.sessions import service`
- Incorrect: `from src.services.authentication.sessions.service import login_user`
