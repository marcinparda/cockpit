"""Route tests of goals made of named steps: the REST endpoints, with a controlled date (default 2026-03-15)."""

from datetime import date
from uuid import uuid4

import pytest

GOALS = "/api/v1/year-goals"


async def add(client, steps=("Book a trip", "Pack"), **overrides):
    body = {"year": 2026, "name": "Holiday", "type": "steps", "steps": list(steps), **overrides}
    return await client.post(GOALS, json=body)


async def step(client, goal, index, **body):
    goal_now = (await client.get(GOALS, params={"year": goal["year"]})).json()
    target = next(g for g in goal_now if g["id"] == goal["id"])["steps"][index]
    return await client.patch(f"{GOALS}/{goal['id']}/steps/{target['id']}", json=body)


class TestAddGoal:
    async def test_adds_a_goal_with_its_steps_in_order_and_none_done(self, api):
        response = await add(api.client)

        assert response.status_code == 201
        goal = response.json()
        assert [(s["name"], s["done_month"]) for s in goal["steps"]] == [("Book a trip", None), ("Pack", None)]
        assert (goal["steps_done"], goal["steps_total"], goal["achieved"]) == (0, 2, False)

    async def test_a_one_off_goal_is_a_list_with_one_step(self, api):
        goal = (await add(api.client, steps=["Run a marathon"])).json()

        assert (goal["steps_done"], goal["steps_total"]) == (0, 1)

    @pytest.mark.parametrize("steps", [[], [" "]])
    async def test_rejects_a_list_without_any_step(self, api, steps):
        assert (await add(api.client, steps=steps)).status_code == 422

    async def test_rejects_steps_on_another_type(self, api):
        response = await api.client.post(
            GOALS, json={"year": 2026, "name": "Films", "type": "counter", "target": 3, "steps": ["x"]}
        )

        assert response.status_code == 422

    async def test_a_counter_still_needs_a_target(self, api):
        assert (await api.client.post(GOALS, json={"year": 2026, "name": "Films"})).status_code == 422


class TestTick:
    async def test_ticking_a_step_remembers_the_current_month(self, api):
        goal = (await add(api.client)).json()

        ticked = (await step(api.client, goal, 0, done=True)).json()

        assert [s["done_month"] for s in ticked["steps"]] == [3, None]
        assert (ticked["steps_done"], ticked["achieved"]) == (1, False)

    async def test_the_goal_is_achieved_when_every_step_is_done(self, api):
        goal = (await add(api.client)).json()
        await step(api.client, goal, 0, done=True)

        done = (await step(api.client, goal, 1, done=True)).json()

        assert (done["steps_done"], done["steps_total"], done["achieved"]) == (2, 2, True)

    async def test_ticking_a_done_step_again_keeps_its_month(self, api):
        goal = (await add(api.client)).json()
        await step(api.client, goal, 0, done=True)
        api.set_today(date(2026, 5, 1))

        again = (await step(api.client, goal, 0, done=True)).json()

        assert again["steps"][0]["done_month"] == 3

    async def test_the_month_can_be_corrected(self, api):
        goal = (await add(api.client)).json()
        await step(api.client, goal, 0, done=True)

        corrected = (await step(api.client, goal, 0, done_month=1)).json()

        assert corrected["steps"][0]["done_month"] == 1

    async def test_a_step_can_be_ticked_in_a_past_month_directly(self, api):
        goal = (await add(api.client)).json()

        ticked = (await step(api.client, goal, 0, done=True, done_month=2)).json()

        assert ticked["steps"][0]["done_month"] == 2

    async def test_a_future_month_is_refused(self, api):
        goal = (await add(api.client)).json()

        assert (await step(api.client, goal, 0, done=True, done_month=4)).status_code == 422

    async def test_a_step_can_be_unticked(self, api):
        goal = (await add(api.client, steps=["Only"])).json()
        await step(api.client, goal, 0, done=True)

        unticked = (await step(api.client, goal, 0, done=False)).json()

        assert (unticked["steps"][0]["done_month"], unticked["achieved"]) == (None, False)

    async def test_a_month_of_an_unticked_step_is_rejected(self, api):
        goal = (await add(api.client)).json()

        assert (await step(api.client, goal, 0, done=False, done_month=2)).status_code == 422

    async def test_a_month_alone_does_not_tick_an_open_step(self, api):
        goal = (await add(api.client)).json()

        assert (await step(api.client, goal, 0, done_month=2)).status_code == 422

    async def test_a_past_year_ticks_in_december(self, api):
        goal = (await add(api.client, year=2025)).json()

        ticked = (await step(api.client, goal, 0, done=True)).json()

        assert ticked["steps"][0]["done_month"] == 12


class TestEditSteps:
    async def test_a_step_can_be_added_after_the_goal_was_achieved_and_it_stops_being_achieved(self, api):
        goal = (await add(api.client, steps=["Only"])).json()
        achieved = (await step(api.client, goal, 0, done=True)).json()
        assert achieved["achieved"] is True

        added = await api.client.post(f"{GOALS}/{goal['id']}/steps", json={"name": "One more"})

        assert added.status_code == 201
        body = added.json()
        assert [s["name"] for s in body["steps"]] == ["Only", "One more"]
        assert (body["steps_done"], body["steps_total"], body["achieved"]) == (1, 2, False)

    async def test_a_step_can_be_renamed(self, api):
        goal = (await add(api.client)).json()

        renamed = (await step(api.client, goal, 1, name="Pack light")).json()

        assert [s["name"] for s in renamed["steps"]] == ["Book a trip", "Pack light"]

    async def test_a_blank_step_name_is_rejected(self, api):
        goal = (await add(api.client)).json()

        assert (await api.client.post(f"{GOALS}/{goal['id']}/steps", json={"name": " "})).status_code == 422

    async def test_steps_can_be_reordered(self, api):
        goal = (await add(api.client, steps=["A", "B", "C"])).json()
        ids = [s["id"] for s in goal["steps"]]

        reordered = await api.client.put(
            f"{GOALS}/{goal['id']}/steps/order", json={"step_ids": [ids[2], ids[0], ids[1]]}
        )

        assert [s["name"] for s in reordered.json()["steps"]] == ["C", "A", "B"]
        listed = (await api.client.get(GOALS, params={"year": 2026})).json()[0]
        assert [s["name"] for s in listed["steps"]] == ["C", "A", "B"]

    async def test_an_order_that_misses_a_step_is_rejected(self, api):
        goal = (await add(api.client)).json()
        ids = [s["id"] for s in goal["steps"]]

        assert (
            await api.client.put(f"{GOALS}/{goal['id']}/steps/order", json={"step_ids": ids[:1]})
        ).status_code == 422
        assert (
            await api.client.put(f"{GOALS}/{goal['id']}/steps/order", json={"step_ids": [ids[0], str(uuid4())]})
        ).status_code == 422

    async def test_removing_the_last_unfinished_step_achieves_the_goal(self, api):
        goal = (await add(api.client)).json()
        await step(api.client, goal, 0, done=True)

        removed = await api.client.delete(f"{GOALS}/{goal['id']}/steps/{goal['steps'][1]['id']}")

        assert removed.status_code == 200
        assert (removed.json()["steps_total"], removed.json()["achieved"]) == (1, True)

    async def test_the_last_step_cannot_be_removed(self, api):
        goal = (await add(api.client, steps=["Only"])).json()

        assert (await api.client.delete(f"{GOALS}/{goal['id']}/steps/{goal['steps'][0]['id']}")).status_code == 422

    async def test_an_unknown_step_is_a_404(self, api):
        goal = (await add(api.client)).json()

        assert (await api.client.delete(f"{GOALS}/{goal['id']}/steps/{uuid4()}")).status_code == 404

    async def test_another_users_goal_is_a_404(self, api):
        goal = (await add(api.client)).json()
        other = api.as_user()

        response = await other.post(f"{GOALS}/{goal['id']}/steps", json={"name": "x"})

        assert response.status_code == 404

    async def test_steps_of_a_goal_that_is_not_made_of_steps_are_refused(self, api):
        counter = (await api.client.post(GOALS, json={"year": 2026, "name": "Films", "target": 3})).json()

        assert (await api.client.post(f"{GOALS}/{counter['id']}/steps", json={"name": "x"})).status_code == 422


class TestOtherEndpoints:
    async def test_plus_one_and_month_records_are_refused(self, api):
        goal = (await add(api.client)).json()

        assert (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).status_code == 422
        assert (await api.client.put(f"{GOALS}/{goal['id']}/months/3", json={"amount": 1})).status_code == 422

    async def test_the_type_cannot_change_to_or_from_steps(self, api):
        goal = (await add(api.client)).json()
        counter = (await api.client.post(GOALS, json={"year": 2026, "name": "Films", "target": 3})).json()

        assert (await api.client.patch(f"{GOALS}/{goal['id']}", json={"type": "counter"})).status_code == 409
        assert (await api.client.patch(f"{GOALS}/{counter['id']}", json={"type": "steps"})).status_code == 409

    async def test_the_goal_can_be_renamed(self, api):
        goal = (await add(api.client)).json()

        renamed = await api.client.patch(f"{GOALS}/{goal['id']}", json={"name": "Trip"})

        assert renamed.status_code == 200
        assert renamed.json()["steps_total"] == 2
