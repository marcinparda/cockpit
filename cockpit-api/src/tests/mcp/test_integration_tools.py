"""Budget, tasks and CV MCP tools through a real in-memory MCP client session."""
import json

import httpx
import pytest
import respx
from mcp.shared.memory import create_connected_server_and_client_session
from mcp.types import Tool

from src.core.config import settings
from src.services.mcp.server import mcp

ACTUAL_URL = "http://actual.test"
SYNC_ID = "budget-1"
BUDGET = f"{ACTUAL_URL}/v1/budgets/{SYNC_ID}"

READ_TOOLS = {
    "actual_list_accounts", "actual_list_categories", "actual_list_payees", "actual_search_transactions",
    "vikunja_list_projects", "vikunja_get_tasks", "vikunja_list_users",
    "get_cv_base_preset", "preview_cv_preset",
}
WRITE_TOOLS = {
    "actual_create_account", "actual_create_transaction", "actual_batch_create_transactions",
    "vikunja_create_task", "vikunja_assign_user_to_task",
}
DESTRUCTIVE_TOOLS = {
    "actual_update_transaction", "actual_delete_transaction",
    "vikunja_update_task", "vikunja_delete_task", "vikunja_remove_assignee",
}


async def list_tools() -> dict[str, Tool]:
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return {t.name: t for t in (await client.list_tools()).tools}


async def call(name: str, args: dict):
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return await client.call_tool(name, args)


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
    async def test_read_tools_are_read_only_and_closed_world(self):
        tools = await list_tools()
        for name in READ_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is True, name
            assert a.openWorldHint is False, name

    async def test_write_tools_are_non_destructive_non_idempotent(self):
        tools = await list_tools()
        for name in WRITE_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is False, name
            assert a.destructiveHint is False, name
            assert a.idempotentHint is False, name

    async def test_update_and_delete_tools_are_destructive(self):
        tools = await list_tools()
        for name in DESTRUCTIVE_TOOLS:
            a = tools[name].annotations
            assert a is not None, name
            assert a.readOnlyHint is False, name
            assert a.destructiveHint is True, name
            assert a.idempotentHint is False, name

    async def test_cv_search_and_save_annotations(self):
        tools = await list_tools()
        search = tools["search_company"].annotations
        assert search is not None and search.readOnlyHint is True and search.openWorldHint is True
        save = tools["save_cv_preset"].annotations
        assert save is not None and save.readOnlyHint is False
        assert save.destructiveHint is True and save.idempotentHint is True


class TestEnumParameters:
    async def test_vikunja_get_tasks_sort_and_order_are_enums(self):
        tool = (await list_tools())["vikunja_get_tasks"]
        assert sorted(enum_of(tool, "sort_by")) == ["created", "due_date", "priority", "title"]
        assert sorted(enum_of(tool, "order_by")) == ["asc", "desc"]

    async def test_brain_get_links_direction_is_enum(self):
        tool = (await list_tools())["brain_get_links"]
        assert sorted(enum_of(tool, "direction")) == ["both", "in", "out"]


class TestDescriptionContracts:
    async def test_actual_descriptions_state_real_results(self):
        tools = await list_tools()
        assert "{id, name, offbudget, closed}" in tools["actual_list_accounts"].description
        assert "{id, name, group_id, is_income, hidden}" in tools["actual_list_categories"].description
        assert "category name, not the ID" in tools["actual_search_transactions"].description
        for name in ("actual_create_transaction", "actual_batch_create_transactions"):
            assert "'ok'" in tools[name].description, name
        assert "creates the payee" in tools["actual_update_transaction"].description
        assert "Cannot be undone" in tools["actual_delete_transaction"].description

    async def test_vikunja_get_tasks_explains_cross_project_merge(self):
        d = (await list_tools())["vikunja_get_tasks"].description
        assert "concatenat" in d
        assert "within each project" in d
        assert "skip" in d

    async def test_cv_descriptions_state_contracts(self):
        tools = await list_tools()
        assert "absent sections are omitted" in tools["get_cv_base_preset"].description
        preview = tools["preview_cv_preset"].description
        for section in ("header", "summary", "skills", "achievements", "experience", "education", "projects", "courses"):
            assert section in preview
        assert "dropped" in preview
        assert "overwrites" in tools["save_cv_preset"].description
        assert "preview_cv_preset" in tools["save_cv_preset"].description
        search = tools["search_company"].description
        assert "5" in search and "snippets" in search and "not page content" in search

    async def test_brain_search_output_schema_has_items_only(self):
        schema = (await list_tools())["brain_search_notes"].outputSchema
        assert schema is not None
        assert "items" in schema["properties"]
        assert "next_cursor" not in schema["properties"]
        assert "total" not in schema["properties"]

    async def test_brain_examples_are_not_skill_graph_specific(self):
        tools = await list_tools()
        for name in ("brain_query_notes", "brain_batch"):
            d = tools[name].description
            assert "skill graph" not in d, name
            assert "claimed_level" not in d, name
            assert "Verification log" not in d, name


@pytest.fixture
def actual(monkeypatch):
    monkeypatch.setattr(settings, "ACTUAL_HTTP_API_URL", ACTUAL_URL)
    monkeypatch.setattr(settings, "ACTUAL_BUDGET_SYNC_ID", SYNC_ID)
    with respx.mock(assert_all_called=False) as router:
        router.patch(f"{BUDGET}/transactions/t1").mock(return_value=httpx.Response(200, json={"data": "ok"}))
        yield router


def sent_json(route: respx.Route) -> dict:
    return json.loads(route.calls.last.request.content)


class TestUpdateTransactionPayee:
    async def test_existing_payee_matched_case_insensitively_and_id_sent(self, actual):
        actual.get(f"{BUDGET}/payees").mock(return_value=httpx.Response(200, json={"data": [
            {"id": "p1", "name": "Biedronka"}, {"id": "p2", "name": "Lidl"},
        ]}))
        create = actual.post(f"{BUDGET}/payees")
        r = await call("actual_update_transaction", {"transaction_id": "t1", "payee_name": "LIDL"})
        assert not r.isError
        assert not create.called
        assert sent_json(actual.routes[0]) == {"transaction": {"payee": "p2"}}

    async def test_unknown_payee_is_created_and_its_id_sent(self, actual):
        actual.get(f"{BUDGET}/payees").mock(return_value=httpx.Response(200, json={"data": [{"id": "p1", "name": "Biedronka"}]}))
        create = actual.post(f"{BUDGET}/payees").mock(return_value=httpx.Response(200, json={"data": "new-id"}))
        r = await call("actual_update_transaction", {"transaction_id": "t1", "payee_name": "Żabka", "notes": "x"})
        assert not r.isError
        assert sent_json(create) == {"payee": {"name": "Żabka"}}
        assert sent_json(actual.routes[0]) == {"transaction": {"payee": "new-id", "notes": "x"}}

    async def test_update_without_payee_name_makes_no_payee_calls(self, actual):
        payees = actual.route(url__startswith=f"{BUDGET}/payees")
        r = await call("actual_update_transaction", {"transaction_id": "t1", "category_id": "c1"})
        assert not r.isError
        assert not payees.called
        assert sent_json(actual.routes[0]) == {"transaction": {"category": "c1"}}
