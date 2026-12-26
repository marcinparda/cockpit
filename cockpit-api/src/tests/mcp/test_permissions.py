"""Per-tool / per-resource permission checks on the MCP server (ADR 0002 model, option C)."""

from collections.abc import Callable

import pytest
from mcp.server.fastmcp.resources import FunctionResource
from mcp.shared.memory import create_connected_server_and_client_session
from mcp.types import TextContent
from pydantic import AnyUrl

from src.core.config import settings
from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.permissions import declared_permission
from src.services.mcp.server import mcp
from src.tests.factories import make_note_file

R, C, U, D = Actions.READ, Actions.CREATE, Actions.UPDATE, Actions.DELETE


async def call(name: str, args: dict | None = None):
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return await client.call_tool(name, args or {})


def _registered() -> dict[str, Callable[..., object]]:
    fns: dict[str, Callable[..., object]] = {t.name: t.fn for t in mcp._tool_manager.list_tools()}
    for r in mcp._resource_manager.list_resources():
        assert isinstance(r, FunctionResource), r  # only function resources carry a permission declaration
        fns[str(r.uri)] = r.fn
    fns.update({t.uri_template: t.fn for t in mcp._resource_manager.list_templates()})
    return fns


class TestEveryToolDeclaresAPermission:
    """Guard: adding a tool or resource without `@requires` fails here."""

    def test_all_registered_tools_and_resources_declare_exactly_one_permission(self):
        fns = _registered()
        assert len(fns) >= 30
        undeclared = [name for name, fn in fns.items() if declared_permission(fn) is None]
        assert undeclared == []

    def test_mapping_follows_feature_prefix_and_annotation(self):
        feature_by_prefix = {
            "actual_": Features.ACTUAL,
            "vikunja_": Features.VIKUNJA,
            "brain_": Features.BRAIN,
            "year_goals_": Features.YEAR_GOALS,
            "brain://": Features.BRAIN,
        }
        cv = {"get_cv_base_preset", "preview_cv_preset", "save_cv_preset", "search_company"}
        tools = {t.name: t for t in mcp._tool_manager.list_tools()}
        for name, tool in tools.items():
            declared = declared_permission(tool.fn)
            assert declared is not None, name
            feature, action = declared
            if name in cv:
                assert feature == Features.CV, name
            else:
                assert feature == next(f for p, f in feature_by_prefix.items() if name.startswith(p)), name
            assert tool.annotations is not None, name
            if tool.annotations.readOnlyHint:
                assert action == R, name
            else:
                assert action != R, name
        for fn in list(_registered().values()):
            declared = declared_permission(fn)
            assert declared is not None and declared[0] in (
                Features.BRAIN,
                Features.ACTUAL,
                Features.VIKUNJA,
                Features.CV,
                Features.YEAR_GOALS,
            )

    def test_specific_actions(self):
        tools = {t.name: declared_permission(t.fn) for t in mcp._tool_manager.list_tools()}
        assert tools["brain_delete_note"] == (Features.BRAIN, D)
        assert tools["brain_create_note"] == (Features.BRAIN, C)
        assert tools["brain_update_note"] == (Features.BRAIN, U)
        assert tools["brain_batch"] == (Features.BRAIN, U)
        assert tools["actual_delete_transaction"] == (Features.ACTUAL, D)
        assert tools["save_cv_preset"] == (Features.CV, C)
        assert tools["vikunja_update_task"] == (Features.VIKUNJA, U)


class TestEnforcement:
    @pytest.fixture(autouse=True)
    def _vault(self, tmp_path, monkeypatch):
        monkeypatch.setattr(settings, "BRAIN_NOTES_PATH", str(tmp_path))
        make_note_file(tmp_path, "n.md", title="N", type="note")
        self.vault = tmp_path

    async def test_admin_lists_and_calls_tools_in_every_group(self, mcp_grants):
        async with create_connected_server_and_client_session(mcp._mcp_server) as client:
            names = {t.name for t in (await client.list_tools()).tools}
            assert {"brain_get_note", "actual_list_accounts", "vikunja_list_projects", "get_cv_base_preset"} <= names
            assert not (await client.call_tool("brain_get_note", {"path": "n.md"})).isError
            # These need Redis/upstream services the test does not fake: passing the permission check is the point.
            for name in ("get_cv_base_preset", "actual_list_accounts", "vikunja_list_projects"):
                r = await client.call_tool(name, {})
                if r.isError:
                    first = r.content[0]
                    assert isinstance(first, TextContent), name
                    assert not first.text.startswith("permission denied"), name

    async def test_user_with_brain_read_reads_but_cannot_delete_or_touch_actual(self, mcp_grants):
        mcp_grants.admin = False
        mcp_grants.granted = {(Features.MCP, R), (Features.BRAIN, R)}
        assert not (await call("brain_get_note", {"path": "n.md"})).isError

        denied = await call("brain_delete_note", {"path": "n.md"})
        assert denied.isError and denied.content[0].text == "permission denied: brain.delete"
        assert (self.vault / "n.md").exists()

        denied = await call("actual_list_accounts")
        assert denied.isError and denied.content[0].text == "permission denied: actual.read"

    async def test_denied_tool_body_does_not_run(self, mcp_grants):
        mcp_grants.admin = False
        r = await call("brain_create_note", {"path": "new.md", "title": "T", "body": "b"})
        assert r.isError
        assert not (self.vault / "new.md").exists()

    async def test_brain_batch_needs_the_strictest_action_it_can_perform(self, mcp_grants):
        mcp_grants.admin = False
        mcp_grants.granted = {(Features.BRAIN, U)}
        r = await call("brain_batch", {"ops": [{"op": "delete", "path": "n.md"}]})
        assert r.isError and r.content[0].text == "permission denied: brain.delete"
        assert (self.vault / "n.md").exists()

        mcp_grants.granted = {(Features.BRAIN, U), (Features.BRAIN, D)}
        r = await call("brain_batch", {"ops": [{"op": "delete", "path": "n.md"}]})
        assert not r.isError

    async def test_missing_user_fails_closed(self, mcp_grants):
        mcp_grants.user_id = None
        r = await call("brain_get_note", {"path": "n.md"})
        assert r.isError and r.content[0].text == "permission denied: brain.read"

    async def test_resources_are_checked_too(self, mcp_grants):
        async with create_connected_server_and_client_session(mcp._mcp_server) as client:
            assert (await client.read_resource(AnyUrl("brain://notes/n.md"))).contents
            mcp_grants.admin = False
            with pytest.raises(Exception, match="permission denied: brain.read"):
                await client.read_resource(AnyUrl("brain://notes/n.md"))
