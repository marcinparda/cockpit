## API Design

### RESTful Principles
Enforced by: review

Use resource-based URLs with appropriate HTTP methods (GET, POST, PUT, PATCH, DELETE).

### Consistent Naming
Enforced by: review

Use lowercase, hyphenated or underscored names consistently across endpoints.

### Versioning
Enforced by: review

Implement versioning (URL path or headers) to manage breaking changes.

### Plural Nouns
Enforced by: review

Use plural nouns for resources (`/users`, `/products`).

### Limited Nesting
Enforced by: review

Keep URL nesting to 2-3 levels maximum for readability.

### Query Parameters
Enforced by: review

Use query parameters for filtering, sorting, and pagination.

### Proper Status Codes
Enforced by: review

Return appropriate HTTP status codes (200, 201, 400, 404, 500).

### Rate Limit Headers
Enforced by: review

Include rate limit information in response headers.

## Project API Patterns

### `/api/v1/` URL Prefix on All Endpoints
Enforced by: review

All REST endpoints prefixed `/api/v1/`. Registered centrally in `main.py` via `include_router()`. Observed: `/api/v1/users`, `/api/v1/authentication`, `/api/v1/brain`, `/api/v1/authorization`.

### `fastapi.status` Constants for HTTP Status Codes
Enforced by: review

Use `status.HTTP_201_CREATED`, `status.HTTP_204_NO_CONTENT` etc. instead of raw integers.

```python
@router.post('/', status_code=status.HTTP_201_CREATED)
```

### `HTTPException` in Service Layer
Enforced by: test (src/tests/architecture/test_modules.py)

Service functions raise `fastapi.HTTPException` directly. No custom exception subclasses in the service layer: the `service.py` and `*_service.py` modules, which is all the test checks. Other modules may define their own errors when they have their own contract and handler: brain's filesystem errors (`services/brain/errors.py`, mapped to HTTP in `main.py`) and `McpPermissionDenied` (`services/mcp/permissions.py`). Repository returns `None` for not-found; service checks and raises.

```python
if not user:
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='User not found')
```
