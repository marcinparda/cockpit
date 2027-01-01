"""MCP Year goals tools through a real in-memory MCP client session, over the same service as the REST API."""

import json
import uuid
from unittest.mock import AsyncMock

import pytest
from mcp.shared.memory import create_connected_server_and_client_session

import src.main  # noqa: F401  registers every ORM model, so the mappers configure
from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.server import mcp
from src.services.year_goals import service
from src.services.year_goals.schemas import YearGoalCreate


async def call(name: str, args: dict | None = None):
    async with create_connected_server_and_client_session(mcp._mcp_server) as client:
        return await client.call_tool(name, args or {})


def data(result) -> dict:
    return result.structuredContent if result.structuredContent is not None else json.loads(result.content[0].text)


async def add_goal(mcp_grants, **fields) -> dict:
    body = {"year": 2026, "name": "Films", "type": "counter", "target": 30, **fields}
    goal = await service.create_goal(AsyncMock(), mcp_grants.user_id, YearGoalCreate(**body))
    return goal.model_dump(mode="json")


class TestList:
    async def test_lists_a_years_goals_with_progress_state_pace_and_successful_months(self, store, mcp_grants):
        films = await add_goal(mcp_grants, starting_amount=2)
        await add_goal(mcp_grants, name="Workouts", type="monthly", target=12)
        await call("year_goals_add_to_month", {"goal_id": films["id"], "month": 3, "amount": 3})

        result = await call("year_goals_list", {"year": 2026})

        assert not result.isError
        by_name = {g["name"]: g for g in data(result)["goals"]}
        assert by_name["Films"]["total"] == 5
        assert by_name["Films"]["achieved"] is False
        assert by_name["Films"]["pace"] is not None
        assert by_name["Workouts"]["successful_months"] == 0
        assert "months" not in by_name["Films"]

    async def test_only_the_users_own_goals(self, store, mcp_grants):
        await add_goal(mcp_grants)
        mcp_grants.user_id = uuid.uuid4()

        assert data(await call("year_goals_list", {"year": 2026}))["goals"] == []


class TestGet:
    async def test_reads_months_and_notes(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        await call("year_goals_set_month", {"goal_id": goal["id"], "month": 2, "amount": 4, "note": "Oscars"})

        result = data(await call("year_goals_get", {"goal_id": goal["id"]}))

        assert result["months"] == [{"month": 2, "amount": 4, "note": "Oscars"}]

    async def test_another_users_goal_is_not_found(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        mcp_grants.user_id = uuid.uuid4()

        result = await call("year_goals_get", {"goal_id": goal["id"]})

        assert result.isError
        assert data(result)["error"]["code"] == "not_found"


class TestAddAndSet:
    async def test_updating_a_month_loads_the_goal_once(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        store.goal_loads = 0

        await call("year_goals_set_month", {"goal_id": goal["id"], "month": 2, "amount": 4})

        assert store.goal_loads == 1

    async def test_add_adds_each_time(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        args = {"goal_id": goal["id"], "month": 3, "amount": 3}

        await call("year_goals_add_to_month", args)
        result = data(await call("year_goals_add_to_month", args))

        assert result["total"] == 6

    async def test_set_repeated_changes_nothing(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        args = {"goal_id": goal["id"], "month": 3, "amount": 3}

        await call("year_goals_set_month", args)
        result = data(await call("year_goals_set_month", args))

        assert result["total"] == 3

    async def test_set_note_keeps_the_amount_and_blank_clears_it(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        await call("year_goals_set_month", {"goal_id": goal["id"], "month": 3, "amount": 3})

        noted = data(await call("year_goals_set_month", {"goal_id": goal["id"], "month": 3, "note": "Dune"}))
        cleared = data(await call("year_goals_set_month", {"goal_id": goal["id"], "month": 3, "note": ""}))

        assert noted["months"] == [{"month": 3, "amount": 3, "note": "Dune"}]
        assert cleared["months"] == [{"month": 3, "amount": 3, "note": None}]

    async def test_set_an_average_value(self, store, mcp_grants):
        goal = await add_goal(
            mcp_grants, name="YouTube", type="average", target=60, direction="at_most", format="duration"
        )

        result = data(await call("year_goals_set_month", {"goal_id": goal["id"], "month": 3, "amount": 50}))

        assert result["successful_months"] == 1

    @pytest.mark.parametrize(
        ("tool", "args", "message"),
        [
            ("year_goals_add_to_month", {"month": 4, "amount": 1}, "future"),
            ("year_goals_set_month", {"month": 4, "amount": 1}, "future"),
            ("year_goals_set_month", {"month": 3}, "amount, a note"),
        ],
    )
    async def test_wrong_input_gives_an_error_the_agent_can_act_on(self, store, mcp_grants, tool, args, message):
        goal = await add_goal(mcp_grants)

        result = await call(tool, {"goal_id": goal["id"], **args})

        assert result.isError
        assert data(result)["error"]["code"] == "invalid_input"
        assert message in data(result)["error"]["message"]

    async def test_month_out_of_range_is_refused(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)

        assert (await call("year_goals_set_month", {"goal_id": goal["id"], "month": 13, "amount": 1})).isError

    async def test_add_to_an_average_says_to_set_it(self, store, mcp_grants):
        goal = await add_goal(mcp_grants, type="average", target=60, direction="at_most", format="duration")

        result = await call("year_goals_add_to_month", {"goal_id": goal["id"], "month": 3, "amount": 5})

        assert result.isError
        assert "value" in data(result)["error"]["message"]

    async def test_cannot_change_another_users_goal(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        mcp_grants.user_id = uuid.uuid4()

        result = await call("year_goals_set_month", {"goal_id": goal["id"], "month": 3, "amount": 1})

        assert data(result)["error"]["code"] == "not_found"


class TestSteps:
    async def test_tick_and_untick_a_step(self, store, mcp_grants):
        goal = await add_goal(mcp_grants, name="Holiday", type="steps", target=None, steps=["Book", "Pack"])
        step = goal["steps"][0]["id"]
        args = {"goal_id": goal["id"], "step_id": step}

        ticked = data(await call("year_goals_set_step", {**args, "done": True}))
        again = data(await call("year_goals_set_step", {**args, "done": True}))
        unticked = data(await call("year_goals_set_step", {**args, "done": False}))

        assert (ticked["steps_done"], again["steps_done"], unticked["steps_done"]) == (1, 1, 0)
        assert ticked["steps"][0]["done_month"] == 3


class TestCreate:
    async def test_creates_a_yearly_counter_with_a_starting_amount_in_a_new_category(self, store, mcp_grants):
        result = await call(
            "year_goals_create",
            {"year": 2026, "name": "Films", "type": "counter", "target": 30, "starting_amount": 33, "category": "Pop"},
        )

        assert not result.isError
        goal = data(result)
        assert (goal["name"], goal["target"], goal["total"], goal["achieved"]) == ("Films", 30, 33, True)
        assert goal["category_name"] == "Pop"
        assert goal["months"] == []

    async def test_two_calls_naming_the_same_new_category_both_succeed(self, store, mcp_grants):
        store.rival = "Pop"

        result = await call("year_goals_create", {"year": 2026, "name": "Films", "target": 30, "category": "Pop"})

        assert not result.isError
        assert len(store.categories) == 1
        assert data(result)["category_id"] == str(store.categories[0].id)

    async def test_reuses_a_category_of_the_same_name(self, store, mcp_grants):
        first = data(await call("year_goals_create", {"year": 2026, "name": "Films", "target": 30, "category": "Pop"}))
        second = data(await call("year_goals_create", {"year": 2026, "name": "Books", "target": 12, "category": "Pop"}))

        assert first["category_id"] == second["category_id"]
        assert len(store.categories) == 1

    async def test_creates_an_average_and_a_goal_made_of_steps(self, store, mcp_grants):
        wake = data(
            await call(
                "year_goals_create",
                {
                    "year": 2026,
                    "name": "Wake",
                    "type": "average",
                    "target": 510,
                    "direction": "at_most",
                    "format": "time",
                },
            )
        )
        trip = data(
            await call("year_goals_create", {"year": 2026, "name": "Trip", "type": "steps", "steps": ["Book", "Go"]})
        )

        assert (wake["type"], wake["direction"], wake["format"]) == ("average", "at_most", "time")
        assert [s["name"] for s in trip["steps"]] == ["Book", "Go"]

    async def test_the_goal_belongs_to_the_user(self, store, mcp_grants):
        await call("year_goals_create", {"year": 2026, "name": "Films", "target": 30})
        mcp_grants.user_id = uuid.uuid4()

        assert data(await call("year_goals_list", {"year": 2026}))["goals"] == []

    @pytest.mark.parametrize(
        ("args", "message"),
        [
            ({"type": "counter"}, "target is required"),
            ({"type": "steps"}, "at least one step"),
            ({"type": "monthly", "target": 12, "starting_amount": 3}, "starting amount"),
        ],
    )
    async def test_wrong_input_gives_an_error_the_agent_can_act_on(self, store, mcp_grants, args, message):
        result = await call("year_goals_create", {"year": 2026, "name": "Goal", **args})

        assert result.isError
        assert data(result)["error"]["code"] == "invalid_input"
        assert message in data(result)["error"]["message"]

    @pytest.mark.parametrize(
        ("args", "message"),
        [
            ({"unit": "u" * 21}, "unit: String should have at most 20 characters"),
            ({"category": " "}, "category: Name must not be blank"),
        ],
    )
    async def test_a_wrong_argument_is_named(self, store, mcp_grants, args, message):
        result = await call("year_goals_create", {"year": 2026, "name": "Goal", "target": 1, **args})

        assert result.isError
        assert data(result)["error"]["code"] == "invalid_input"
        assert message in data(result)["error"]["message"]


class TestDrop:
    async def test_drops_a_goal_with_a_reason(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)

        result = data(await call("year_goals_drop", {"goal_id": goal["id"], "reason": "Lost interest"}))

        assert (result["dropped"], result["drop_reason"]) == (True, "Lost interest")

    async def test_cannot_drop_another_users_goal(self, store, mcp_grants):
        goal = await add_goal(mcp_grants)
        mcp_grants.user_id = uuid.uuid4()

        result = await call("year_goals_drop", {"goal_id": goal["id"]})

        assert data(result)["error"]["code"] == "not_found"


class TestPermissions:
    @pytest.mark.parametrize(
        ("tool", "args", "denied"),
        [
            ("year_goals_list", {"year": 2026}, "year_goals.read"),
            ("year_goals_get", {"goal_id": str(uuid.uuid4())}, "year_goals.read"),
            ("year_goals_add_to_month", {"goal_id": str(uuid.uuid4()), "month": 1, "amount": 1}, "year_goals.update"),
            ("year_goals_set_month", {"goal_id": str(uuid.uuid4()), "month": 1, "amount": 1}, "year_goals.update"),
            (
                "year_goals_set_step",
                {"goal_id": str(uuid.uuid4()), "step_id": str(uuid.uuid4()), "done": True},
                "year_goals.update",
            ),
            ("year_goals_create", {"year": 2026, "name": "Films", "target": 30}, "year_goals.create"),
            ("year_goals_drop", {"goal_id": str(uuid.uuid4())}, "year_goals.update"),
        ],
    )
    async def test_denied_without_the_feature_action(self, store, mcp_grants, tool, args, denied):
        other_action = Actions.READ if denied == "year_goals.create" else Actions.CREATE
        mcp_grants.admin = False
        mcp_grants.granted = {(Features.YEAR_GOALS, other_action)}

        result = await call(tool, args)

        assert result.isError
        assert data(result)["error"]["message"] == f"permission denied: {denied}"
