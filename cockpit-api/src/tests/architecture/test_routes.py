"""Route-level backend standards (docs/standards/backend/api.md, architecture.md): path shape, permission
guards, status constants, injected sessions and auth, async layers. Walks the live FastAPI routes and the
router, service and repository sources."""

import ast
import re
from collections.abc import Callable, Iterator
from pathlib import Path

from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute

from src.main import app
from src.services.authorization.permissions.dependencies import require_admin_role, require_permission
from src.tests.architecture.sources import app_files, parse, where

API_PREFIX = "/api/v1/"
MAX_NESTING = 3

# Protocol and infrastructure routes whose paths are fixed by their protocol or by the deployment.
OUTSIDE_API_PREFIX = re.compile(r"^/$|^/health(/|$)|^/\.well-known/|^/oauth/")

# Routes that need no permission: sign-in, sign-out and token refresh, and self-service on the caller's
# own account. Routes outside /api/v1 (above) are exempt too.
AUTH_ROUTES = re.compile(
    r"^/api/v1/authentication/(sessions/(login|logout|me|magic-link/(availability|request|preview|redeem|redeem-code))|tokens/refresh|passwords/change)$"
    r"|^/api/v1/authorization/(roles|user-permissions)/me$"
)

# Listening to the Meeple Narrator needs only a session (ADR 0002), so these reads take get_current_user
# instead of a Permission. The managing routes on the same paths still need one.
SESSION_ONLY_ROUTES = {
    ("GET", "/api/v1/meeple/narrator/games"),
    ("GET", "/api/v1/meeple/narrator/games/{game_id}/recordings/{recording_id}/audio"),
}

LAYER_MODULE = re.compile(r"(^|_)(router|service|repository)$")

# Sessions and auth that a router must take through Depends(), never call itself.
INJECTED = {"get_db", "async_session_maker", "get_current_user", "require_admin_role", "require_permission"}

PERMISSION_CHECKER = require_permission.__qualname__ + ".<locals>.permission_checker"


def _api_routes() -> list[APIRoute]:
    return [route for route in app.routes if isinstance(route, APIRoute)]


def _label(route: APIRoute) -> str:
    return f"{','.join(sorted(route.methods))} {route.path}"


def _dependency_calls(dependant: Dependant) -> Iterator[Callable[..., object]]:
    for sub in dependant.dependencies:
        if sub.call is not None:
            yield sub.call
        yield from _dependency_calls(sub)


def _is_guard(call: Callable[..., object]) -> bool:
    return call is require_admin_role or (
        call.__module__ == require_permission.__module__ and call.__qualname__ == PERMISSION_CHECKER
    )


def _is_session_only(route: APIRoute) -> bool:
    return route.methods is not None and all((method, route.path) in SESSION_ONLY_ROUTES for method in route.methods)


def _nesting(path: str) -> int:
    """Resource levels: one, plus one for each static segment that follows a path parameter.
    `/users/{id}/permissions/{pid}` has 2; `/authentication/sessions/magic-link/redeem` has 1."""
    levels, after_param = 1, False
    for segment in filter(None, path.removeprefix(API_PREFIX).split("/")):
        if segment.startswith("{"):
            after_param = True
        elif after_param:
            levels, after_param = levels + 1, False
    return levels


def _layer_files() -> Iterator[Path]:
    return (path for path in app_files() if LAYER_MODULE.search(path.stem))


def test_routes_are_discovered() -> None:
    assert len(_api_routes()) >= 50


def test_route_paths_are_versioned_lowercase_and_shallow() -> None:
    violations = []
    for route in _api_routes():
        if OUTSIDE_API_PREFIX.search(route.path):
            continue
        if not route.path.startswith(API_PREFIX):
            violations.append(f"{_label(route)}: not under {API_PREFIX}")
        static = [s for s in route.path.split("/") if s and not s.startswith("{")]
        if any(s != s.lower() for s in static):
            violations.append(f"{_label(route)}: not lowercase")
        if _nesting(route.path) > MAX_NESTING:
            violations.append(f"{_label(route)}: nested deeper than {MAX_NESTING} levels")

    assert violations == []


def test_business_routes_require_a_permission() -> None:
    unguarded = [
        _label(route)
        for route in _api_routes()
        if not OUTSIDE_API_PREFIX.search(route.path)
        and not AUTH_ROUTES.search(route.path)
        and not _is_session_only(route)
        and not any(_is_guard(call) for call in _dependency_calls(route.dependant))
    ]

    assert unguarded == [], "depend on require_permission (or require_admin_role for admin-only routes)"


def test_status_codes_use_status_constants() -> None:
    violations = [
        where(path, node)
        for path in app_files()
        for node in ast.walk(parse(path))
        if isinstance(node, ast.keyword)
        and node.arg == "status_code"
        and isinstance(node.value, ast.Constant)
        and isinstance(node.value.value, int)
    ]

    assert violations == [], "use fastapi.status constants, e.g. status.HTTP_404_NOT_FOUND"


def _called_name(node: ast.Call) -> str:
    func = node.func
    return func.id if isinstance(func, ast.Name) else func.attr if isinstance(func, ast.Attribute) else ""


def test_routers_inject_sessions_and_auth() -> None:
    violations = []
    for path in app_files():
        if path.stem != "router":
            continue
        tree = parse(path)
        inside_depends = {
            id(arg)
            for node in ast.walk(tree)
            if isinstance(node, ast.Call) and _called_name(node) == "Depends"
            for arg in node.args
        }
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and _called_name(node) in INJECTED and id(node) not in inside_depends:
                violations.append(f"{where(path, node)}: {_called_name(node)}()")

    assert violations == [], "take sessions and auth through Depends(), never call them in a route"


def test_layer_functions_are_async() -> None:
    violations = [
        f"{where(path, node)}: def {node.name}"
        for path in _layer_files()
        for node in parse(path).body
        if isinstance(node, ast.FunctionDef) and not node.name.startswith("_")
    ]

    assert violations == [], "router, service and repository functions are async def (private helpers excepted)"
