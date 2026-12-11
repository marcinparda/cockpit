"""Budget, tasks and CV MCP tools through a real in-memory MCP client session."""

import json
from collections.abc import Iterator
from dataclasses import asdict
from typing import Any

import httpx
import pytest
import respx
from mcp.shared.memory import create_connected_server_and_client_session
from mcp.types import CallToolResult, Tool

from src.core.config import settings
from src.services.mcp import telemetry
from src.services.mcp.server import mcp

ACTUAL_URL = "http://actual.test"
SYNC_ID = "budget-1"
BUDGET = f"{ACTUAL_URL}/v1/budgets/{SYNC_ID}"

READ_TOOLS = {
    "actual_list_accounts",
    "actual_list_categories",
    "actual_list_payees",
    "actual_search_transactions",
    "vikunja_list_projects",
    "vikunja_get_tasks",
    "vikunja_list_users",
    "get_cv_base_preset",
    "preview_cv_preset",
}
WRITE_TOOLS = {
    "actual_create_account",
    "actual_create_transaction",
    "actual_batch_create_transactions",
    "vikunja_create_task",
    "vikunja_assign_user_to_task",
}
DESTRUCTIVE_TOOLS = {
    "actual_update_transaction",
    "actual_delete_transaction",
    "vikunja_update_task",
    "vikunja_delete_task",
    "vikunja_remove_assignee",
}


async def list_tools() -> dict[str, Tool]:
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return {t.name: t for t in (await client.list_tools()).tools}


async def call(name: str, args: dict[str, Any]) -> CallToolResult:
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return await client.call_tool(name, args)


def desc(tool: Tool) -> str:
    assert tool.description, tool.name
    return tool.description


def enum_of(tool: Tool, param: str) -> list[str]:
    """Allowed values for a parameter, whether declared directly or inside an anyOf (optional params)."""
    schema = tool.inputSchema["properties"][param]
    for option in [schema, *schema.get("anyOf", [])]:
        if "enum" in option:
            return option["enum"]
        if "$ref" in option:
            return tool.inputSchema["$defs"][option["$ref"].split("/")[-1]]["enum"]
    raise AssertionError(f"{tool.name}.{param} has no enum: {schema}")


class TestAnnotations:
    async def test_read_tools_are_read_only_and_closed_world(self) -> None:
        tools = await list_tools()
        for name in READ_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is True, name
            assert a.openWorldHint is False, name

    async def test_write_tools_are_non_destructive_non_idempotent(self) -> None:
        tools = await list_tools()
        for name in WRITE_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is False, name
            assert a.destructiveHint is False, name
            assert a.idempotentHint is False, name

    async def test_update_and_delete_tools_are_destructive(self) -> None:
        tools = await list_tools()
        for name in DESTRUCTIVE_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is False, name
            assert a.destructiveHint is True, name
            assert a.idempotentHint is False, name

    async def test_cv_search_and_save_annotations(self) -> None:
        tools = await list_tools()
        search = tools["search_company"].annotations
        assert search is not None and search.readOnlyHint is True and search.openWorldHint is True
        save = tools["save_cv_preset"].annotations
        assert save is not None and save.readOnlyHint is False
        assert save.destructiveHint is True and save.idempotentHint is True


class TestEnumParameters:
    async def test_vikunja_get_tasks_sort_and_order_are_enums(self) -> None:
        tool = (await list_tools())["vikunja_get_tasks"]
        assert sorted(enum_of(tool, "sort_by")) == ["created", "due_date", "priority", "title"]
        assert sorted(enum_of(tool, "order_by")) == ["asc", "desc"]

    async def test_brain_get_links_direction_is_enum(self) -> None:
        tool = (await list_tools())["brain_get_links"]
        assert sorted(enum_of(tool, "direction")) == ["both", "in", "out"]


class TestDescriptionContracts:
    async def test_actual_descriptions_state_real_results(self) -> None:
        tools = await list_tools()
        assert "{id, name, offbudget, closed}" in desc(tools["actual_list_accounts"])
        assert "{id, name, group_id, is_income, hidden}" in desc(tools["actual_list_categories"])
        assert "category name, not the ID" in desc(tools["actual_search_transactions"])
        for name in ("actual_create_transaction", "actual_batch_create_transactions"):
            assert '{"message": "ok"}' in desc(tools[name]), name
        assert "creates the payee" in desc(tools["actual_update_transaction"])
        assert "Cannot be undone" in desc(tools["actual_delete_transaction"])

    async def test_vikunja_get_tasks_explains_cross_project_merge(self) -> None:
        d = desc((await list_tools())["vikunja_get_tasks"])
        assert "concatenat" in d
        assert "within each project" in d
        assert "failed_projects" in d
        assert "silently" not in d

    async def test_cv_descriptions_state_contracts(self) -> None:
        tools = await list_tools()
        assert "absent sections are omitted" in desc(tools["get_cv_base_preset"])
        preview = desc(tools["preview_cv_preset"])
        for section in (
            "header",
            "summary",
            "skills",
            "achievements",
            "experience",
            "education",
            "projects",
            "courses",
        ):
            assert section in preview
        assert "dropped" in preview
        assert "overwrites" in desc(tools["save_cv_preset"])
        assert "preview_cv_preset" in desc(tools["save_cv_preset"])
        search = desc(tools["search_company"])
        assert "5" in search and "snippets" in search and "not page content" in search

    async def test_brain_search_output_schema_has_items_only(self) -> None:
        schema = (await list_tools())["brain_search_notes"].outputSchema
        assert schema is not None
        assert "items" in schema["properties"]
        assert "next_cursor" not in schema["properties"]
        assert "total" not in schema["properties"]

    async def test_brain_examples_are_not_skill_graph_specific(self) -> None:
        tools = await list_tools()
        for name in ("brain_query_notes", "brain_batch"):
            d = desc(tools[name])
            assert "skill graph" not in d, name
            assert "claimed_level" not in d, name
            assert "Verification log" not in d, name


@pytest.fixture
def actual(monkeypatch: pytest.MonkeyPatch) -> Iterator[respx.MockRouter]:
    monkeypatch.setattr(settings, "ACTUAL_HTTP_API_URL", ACTUAL_URL)
    monkeypatch.setattr(settings, "ACTUAL_BUDGET_SYNC_ID", SYNC_ID)
    with respx.mock(assert_all_called=False) as router:
        router.patch(f"{BUDGET}/transactions/t1", name="patch").mock(
            return_value=httpx.Response(200, json={"data": "ok"})
        )
        yield router


def sent_json(route: respx.Route) -> dict[str, Any]:
    return json.loads(route.calls.last.request.content)


class TestUpdateTransactionPayee:
    async def test_existing_payee_matched_case_insensitively_and_id_sent(self, actual: respx.MockRouter) -> None:
        actual.get(f"{BUDGET}/payees").mock(
            return_value=httpx.Response(
                200,
                json={
                    "data": [
                        {"id": "p1", "name": "Biedronka"},
                        {"id": "p2", "name": "Lidl"},
                    ]
                },
            )
        )
        create = actual.post(f"{BUDGET}/payees")
        r = await call("actual_update_transaction", {"transaction_id": "t1", "payee_name": "LIDL"})
        assert not r.isError
        assert not create.called
        assert sent_json(actual.routes["patch"]) == {"transaction": {"payee": "p2"}}

    async def test_unknown_payee_is_created_and_its_id_sent(self, actual: respx.MockRouter) -> None:
        actual.get(f"{BUDGET}/payees").mock(
            return_value=httpx.Response(200, json={"data": [{"id": "p1", "name": "Biedronka"}]})
        )
        create = actual.post(f"{BUDGET}/payees").mock(return_value=httpx.Response(200, json={"data": "new-id"}))
        r = await call("actual_update_transaction", {"transaction_id": "t1", "payee_name": "Żabka", "notes": "x"})
        assert not r.isError
        assert sent_json(create) == {"payee": {"name": "Żabka"}}
        assert sent_json(actual.routes["patch"]) == {"transaction": {"payee": "new-id", "notes": "x"}}

    async def test_transfer_payee_with_same_name_is_not_reused(self, actual: respx.MockRouter) -> None:
        actual.get(f"{BUDGET}/payees").mock(
            return_value=httpx.Response(
                200,
                json={
                    "data": [
                        {"id": "transfer-p", "name": "mBank", "transfer_acct": "acct-1"},
                    ]
                },
            )
        )
        create = actual.post(f"{BUDGET}/payees").mock(return_value=httpx.Response(200, json={"data": "new-id"}))
        r = await call("actual_update_transaction", {"transaction_id": "t1", "payee_name": "mbank"})
        assert not r.isError
        assert sent_json(create) == {"payee": {"name": "mbank"}}
        assert sent_json(actual.routes["patch"]) == {"transaction": {"payee": "new-id"}}

    async def test_update_without_payee_name_makes_no_payee_calls(self, actual: respx.MockRouter) -> None:
        payees = actual.route(url__startswith=f"{BUDGET}/payees")
        r = await call("actual_update_transaction", {"transaction_id": "t1", "category_id": "c1"})
        assert not r.isError
        assert not payees.called
        assert sent_json(actual.routes["patch"]) == {"transaction": {"category": "c1"}}


class TestUpstreamErrors:
    """Upstream HTTP failures come back as `{error: {code: "upstream_error", ...}}` with isError, and are recorded."""

    @pytest.fixture
    def sink(self) -> Iterator[Any]:
        from src.tests.mcp.test_telemetry import RecordingSink

        fake = RecordingSink()
        previous = telemetry.set_sink(fake)
        yield fake
        telemetry.set_sink(previous)

    def assert_upstream_error(self, result: CallToolResult, sink: Any, status: int, secret: str) -> None:
        assert result.isError
        assert result.structuredContent is not None
        error = result.structuredContent["error"]
        assert error["code"] == "upstream_error"
        assert error["details"] == {"status": status, "trace_id": sink.calls[0].trace_id}
        assert secret not in json.dumps(result.structuredContent)
        assert secret not in json.dumps([c.model_dump() for c in result.content])
        [rec] = sink.calls
        assert (rec.error_code, rec.http_status) == ("upstream_error", status)
        assert secret not in json.dumps(asdict(rec))

    async def test_budget_tool_returns_upstream_error(self, actual: respx.MockRouter, sink: Any) -> None:
        actual.get(f"{BUDGET}/payees").mock(return_value=httpx.Response(500, text="payee Biedronka 123.45 PLN"))

        result = await call("actual_list_payees", {})

        self.assert_upstream_error(result, sink, 500, "Biedronka")

    async def test_tasks_tool_returns_upstream_error(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", "http://vikunja.test")
        with respx.mock(assert_all_called=False) as router:
            router.post("http://vikunja.test/login").mock(return_value=httpx.Response(200, json={"token": "t"}))
            router.get("http://vikunja.test/projects/7/tasks").mock(
                return_value=httpx.Response(404, text="task Secret dentist")
            )
            result = await call("vikunja_get_tasks", {"project_id": 7})

        self.assert_upstream_error(result, sink, 404, "dentist")

    async def all_projects_call(self, projects: list[int], failing: dict[int, int], projects_status: int = 200) -> Any:
        with respx.mock(assert_all_called=False) as router:
            router.post("http://vikunja.test/login").mock(return_value=httpx.Response(200, json={"token": "t"}))
            router.get("http://vikunja.test/projects").mock(
                return_value=httpx.Response(projects_status, json=[{"id": p} for p in projects])
            )
            for pid in projects:
                status = failing.get(pid)
                router.get(f"http://vikunja.test/projects/{pid}/tasks").mock(
                    return_value=httpx.Response(status, text="secret")
                    if status
                    else httpx.Response(200, json=[{"id": pid * 10}])
                )
            return await call("vikunja_get_tasks", {})

    async def test_all_projects_some_failing_is_partial(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", "http://vikunja.test")
        result = await self.all_projects_call([1, 2, 3], {2: 403})

        assert not result.isError
        assert result.structuredContent == {
            "tasks": [{"id": 10}, {"id": 30}],
            "failed_projects": [{"project_id": 2, "status": 403}],
        }
        [rec] = sink.calls
        assert rec.outcome == "partial"

    async def test_all_projects_ok_is_unchanged(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", "http://vikunja.test")
        result = await self.all_projects_call([1, 2], {})

        assert not result.isError
        assert [json.loads(c.text) for c in result.content] == [{"id": 10}, {"id": 20}]
        assert [r.outcome for r in sink.calls] == ["ok"]

    async def test_all_projects_all_failing_is_upstream_error(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", "http://vikunja.test")
        result = await self.all_projects_call([1, 2], {1: 500, 2: 500})

        self.assert_upstream_error(result, sink, 500, "secret")

    async def test_project_list_failing_is_upstream_error(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        monkeypatch.setattr(settings, "VIKUNJA_BASE_URL", "http://vikunja.test")
        result = await self.all_projects_call([], {}, projects_status=502)

        self.assert_upstream_error(result, sink, 502, "secret")

    async def test_cv_tool_returns_upstream_error(self, monkeypatch: pytest.MonkeyPatch, sink: Any) -> None:
        with respx.mock(assert_all_called=False) as router:
            router.post("https://google.serper.dev/search").mock(return_value=httpx.Response(403, text="bad key"))
            result = await call("search_company", {"query": "Stripe"})

        self.assert_upstream_error(result, sink, 403, "bad key")
