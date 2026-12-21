import json
from typing import Any, Literal, cast

from mcp.server.fastmcp import FastMCP
from mcp.types import CallToolResult, TextContent, ToolAnnotations
from redis.asyncio import Redis

from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.permissions import requires

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DESTRUCTIVE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False)

SortBy = Literal["due_date", "created", "priority", "title"]
OrderBy = Literal["asc", "desc"]


def register_task_tools(mcp: FastMCP) -> None:
    import httpx

    from src.services.vikunja.client import get_vikunja_token, make_vikunja_client

    def _get_redis() -> Redis:
        from src.services.mcp import server

        # redis_client is set in the app lifespan before any tool runs; its stub type is Redis | None
        return cast(Redis, server.redis_client)

    @mcp.tool(annotations=READ)
    @requires(Features.VIKUNJA, Actions.READ)
    async def vikunja_list_projects() -> Any:
        """List all Vikunja projects. Call to get project IDs for task operations."""
        token = await get_vikunja_token(_get_redis())
        async with make_vikunja_client(token) as c:
            resp = await c.get("/projects")
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=READ)
    @requires(Features.VIKUNJA, Actions.READ)
    async def vikunja_get_tasks(
        project_id: int | None = None,
        filter: str | None = None,
        s: str | None = None,
        sort_by: SortBy | None = None,
        order_by: OrderBy | None = None,
        page: int | None = None,
        per_page: int | None = None,
    ) -> Any:
        """Get tasks with optional filters. Filter syntax: field comparator value, joined with &&.
        Examples: 'due_date<=2026-04-24&&done=false' (overdue open tasks), 'done=false' (all open).

        Without project_id, the result concatenates per-project results: filter, sort, page and per_page apply
        within each project, not across the whole list, and projects that return an error are reported, not
        hidden: the result is then {tasks, failed_projects: [{project_id, status}]}, and the answer is incomplete.
        If every project fails, the call fails.

        Args:
            project_id: Filter by project (omit = all projects, see above)
            filter: Filter expression e.g. 'due_date<=2026-04-30&&done=false'
            s: Full-text search
            sort_by: Sort field
            order_by: Sort direction
            page: Page number (per project when project_id is omitted)
            per_page: Results per page, max 500 (per project when project_id is omitted)
        """
        token = await get_vikunja_token(_get_redis())
        params: dict[str, Any] = {}
        for key, val in [
            ("filter", filter),
            ("s", s),
            ("sort_by", sort_by),
            ("order_by", order_by),
            ("page", page),
            ("per_page", per_page),
        ]:
            if val is not None:
                params[key] = val

        async with make_vikunja_client(token) as c:
            if project_id is not None:
                resp = await c.get(f"/projects/{project_id}/tasks", params=params)
                resp.raise_for_status()
                return resp.json()

            # Vikunja doesn't expose a global /tasks endpoint — collect across all projects
            projects_resp = await c.get("/projects")
            projects_resp.raise_for_status()
            projects = projects_resp.json()
            if not isinstance(projects, list):
                projects = [projects]

            all_tasks: list[Any] = []
            failed: list[dict[str, int]] = []
            last_error: httpx.HTTPStatusError | None = None
            attempted = 0
            for project in projects:
                pid = project.get("id")
                if not pid:
                    continue
                attempted += 1
                try:
                    t_resp = await c.get(f"/projects/{pid}/tasks", params=params)
                    t_resp.raise_for_status()
                    tasks = t_resp.json()
                    if isinstance(tasks, list):
                        all_tasks.extend(tasks)
                except httpx.HTTPStatusError as exc:
                    last_error = exc
                    failed.append({"project_id": pid, "status": exc.response.status_code})
            if last_error is not None and len(failed) == attempted:
                raise last_error
            if failed:
                payload = {"tasks": all_tasks, "failed_projects": failed}
                return CallToolResult(
                    content=[TextContent(type="text", text=json.dumps(payload))],
                    structuredContent=payload,
                )
            return all_tasks

    @mcp.tool(annotations=WRITE)
    @requires(Features.VIKUNJA, Actions.CREATE)
    async def vikunja_create_task(
        project_id: int,
        title: str,
        description: str | None = None,
        due_date: str | None = None,
        priority: int | None = None,
        assignees: list[int] | None = None,
    ) -> Any:
        """Create a new task. Use vikunja_list_projects for project_id, vikunja_list_users for assignee IDs.

        Args:
            project_id: Project ID
            title: Task title
            description: Optional description
            due_date: ISO 8601 e.g. '2026-04-30T00:00:00Z'
            priority: 0=none, 1=low, 2=medium, 3=high, 4=urgent, 5=critical
            assignees: List of user IDs from vikunja_list_users
        """
        token = await get_vikunja_token(_get_redis())
        task: dict[str, Any] = {"title": title}
        if description:
            task["description"] = description
        if due_date:
            task["due_date"] = due_date
        if priority is not None:
            task["priority"] = priority
        if assignees:
            task["assignees"] = [{"id": uid} for uid in assignees]

        async with make_vikunja_client(token) as c:
            resp = await c.put(f"/projects/{project_id}/tasks", json=task)
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=DESTRUCTIVE)
    @requires(Features.VIKUNJA, Actions.UPDATE)
    async def vikunja_update_task(
        task_id: int,
        title: str | None = None,
        description: str | None = None,
        done: bool | None = None,
        due_date: str | None = None,
        priority: int | None = None,
    ) -> Any:
        """Update a task (mark done, change due date, title, description, priority).

        Args:
            task_id: Task ID to update
            title: New title
            description: New description
            done: Mark as done/undone
            due_date: New due date ISO 8601
            priority: 0-5
        """
        token = await get_vikunja_token(_get_redis())
        task: dict[str, Any] = {}
        for key, val in [
            ("title", title),
            ("description", description),
            ("done", done),
            ("due_date", due_date),
            ("priority", priority),
        ]:
            if val is not None:
                task[key] = val

        async with make_vikunja_client(token) as c:
            resp = await c.post(f"/tasks/{task_id}", json=task)
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=DESTRUCTIVE)
    @requires(Features.VIKUNJA, Actions.DELETE)
    async def vikunja_delete_task(task_id: int) -> Any:
        """Permanently delete a task.

        Args:
            task_id: Task ID to delete
        """
        token = await get_vikunja_token(_get_redis())
        async with make_vikunja_client(token) as c:
            resp = await c.delete(f"/tasks/{task_id}")
            resp.raise_for_status()
            return {"success": True, "task_id": task_id}

    @mcp.tool(annotations=READ)
    @requires(Features.VIKUNJA, Actions.READ)
    async def vikunja_list_users(s: str | None = None) -> Any:
        """Search users by name/username/email to find IDs for assignment.

        Args:
            s: Search query. Omit to list all.
        """
        token = await get_vikunja_token(_get_redis())
        params: dict[str, Any] = {}
        if s:
            params["s"] = s
        async with make_vikunja_client(token) as c:
            resp = await c.get("/users", params=params)
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=WRITE)
    @requires(Features.VIKUNJA, Actions.UPDATE)
    async def vikunja_assign_user_to_task(task_id: int, user_id: int) -> Any:
        """Assign a user to a task. Use vikunja_list_users to find user_id.

        Args:
            task_id: Task ID
            user_id: User ID from vikunja_list_users
        """
        token = await get_vikunja_token(_get_redis())
        async with make_vikunja_client(token) as c:
            resp = await c.put(f"/tasks/{task_id}/assignees", json={"user_id": user_id})
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=DESTRUCTIVE)
    @requires(Features.VIKUNJA, Actions.UPDATE)
    async def vikunja_remove_assignee(task_id: int, user_id: int) -> Any:
        """Remove a user assignment from a task.

        Args:
            task_id: Task ID
            user_id: User ID to remove
        """
        token = await get_vikunja_token(_get_redis())
        async with make_vikunja_client(token) as c:
            resp = await c.delete(f"/tasks/{task_id}/assignees/{user_id}")
            resp.raise_for_status()
            return {"success": True, "task_id": task_id, "user_id": user_id}
