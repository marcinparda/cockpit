"""Route tests of Pace, dropped goals and the mark for no progress (default date 2026-03-15)."""

from datetime import date

import pytest

GOALS = "/api/v1/year-goals"


async def add(client, **overrides):
    body = {"year": 2026, "name": "30 films", "target": 30, **overrides}
    return (await client.post(GOALS, json=body)).json()


async def put_month(client, goal, month, amount):
    return (await client.put(f"{GOALS}/{goal['id']}/months/{month}", json={"amount": amount})).json()


async def listed(client, year=2026):
    return (await client.get(GOALS, params={"year": year})).json()


class TestPace:
    async def test_spreads_the_target_evenly_from_the_start_month_to_december(self, api):
        goal = await add(api.client)  # starts in March: 10 months of 3

        assert goal["pace"] == {"expected": 3, "difference": -3, "needed_per_month": 3}

    async def test_the_starting_amount_is_no_part_of_the_pace(self, api):
        goal = await add(api.client, starting_amount=6)  # 24 to do in 10 months

        assert goal["pace"]["expected"] == 2.4
        assert goal["pace"]["difference"] == -2.4
        assert goal["pace"]["needed_per_month"] == 2.4

    async def test_being_ahead_needs_nothing_per_month(self, api):
        goal = await add(api.client)

        ahead = await put_month(api.client, goal, 3, 5)

        assert ahead["pace"] == {"expected": 3, "difference": 2, "needed_per_month": None}

    async def test_being_on_the_pace_is_not_behind(self, api):
        goal = await add(api.client)

        on_pace = await put_month(api.client, goal, 3, 3)

        assert on_pace["pace"]["difference"] == 0
        assert on_pace["pace"]["needed_per_month"] is None

    async def test_how_many_a_month_are_enough_counts_the_months_left(self, api):
        await add(api.client)
        api.set_today(date(2026, 6, 10))  # March to June is 4 of the 10 months; 7 months are left

        behind = (await listed(api.client))[0]

        assert behind["pace"]["expected"] == 12
        assert behind["pace"]["difference"] == -12
        assert behind["pace"]["needed_per_month"] == pytest.approx(30 / 7, abs=0.1)

    async def test_a_goal_planned_in_january_spreads_over_twelve_months(self, api):
        api.set_today(date(2026, 1, 5))
        goal = await add(api.client)
        api.set_today(date(2026, 2, 5))

        assert (await listed(api.client))[0]["pace"]["expected"] == 5
        assert goal["pace"]["expected"] == 2.5

    async def test_an_achieved_goal_has_no_pace(self, api):
        goal = await add(api.client, target=5, starting_amount=5)

        assert goal["pace"] is None

    async def test_a_goal_of_a_later_year_has_no_pace(self, api):
        assert (await add(api.client, year=2027))["pace"] is None

    @pytest.mark.parametrize(
        "body",
        [
            {"type": "monthly", "target": 12},
            {"type": "average", "target": 60, "direction": "at_most", "format": "duration"},
            {"type": "steps", "steps": ["One", "Two"]},
        ],
    )
    async def test_the_other_types_have_no_pace(self, api, body):
        assert (await add(api.client, **body))["pace"] is None


class TestRounding:
    async def test_a_tiny_gap_is_on_the_pace_not_behind(self, api):
        goal = await add(api.client, target=30.04)  # 3.004 expected: 0.004 short of 3

        on_pace = await put_month(api.client, goal, 3, 3)

        assert on_pace["pace"]["difference"] == 0
        assert on_pace["pace"]["needed_per_month"] is None


class TestDrop:
    async def test_drops_a_goal_with_a_reason_and_takes_it_back(self, api):
        goal = await add(api.client)

        dropped = await api.client.post(f"{GOALS}/{goal['id']}/drop", json={"reason": "No time"})

        assert dropped.status_code == 200
        assert dropped.json()["dropped"] is True
        assert dropped.json()["drop_reason"] == "No time"
        assert dropped.json()["pace"] is None

        back = await api.client.delete(f"{GOALS}/{goal['id']}/drop")

        assert back.status_code == 200
        assert (back.json()["dropped"], back.json()["drop_reason"]) == (False, None)
        assert back.json()["pace"] is not None

    async def test_the_reason_is_optional_and_a_blank_one_is_none(self, api):
        goal = await add(api.client)

        dropped = (await api.client.post(f"{GOALS}/{goal['id']}/drop", json={"reason": "  "})).json()

        assert (dropped["dropped"], dropped["drop_reason"]) == (True, None)

    async def test_a_dropped_goal_keeps_its_history(self, api):
        goal = await add(api.client)
        await put_month(api.client, goal, 3, 2)

        await api.client.post(f"{GOALS}/{goal['id']}/drop", json={})

        kept = (await listed(api.client))[0]
        assert kept["total"] == 2
        assert [m["amount"] for m in kept["months"]] == [2]

    async def test_a_dropped_goal_of_a_past_year_is_not_marked_as_not_achieved(self, api):
        api.set_today(date(2025, 6, 1))
        goal = await add(api.client, year=2025)
        api.set_today(date(2026, 3, 15))
        await api.client.post(f"{GOALS}/{goal['id']}/drop", json={})

        assert (await listed(api.client, 2025))[0]["not_achieved"] is False

    async def test_another_users_goal_is_not_found(self, api):
        goal = await add(api.client)

        response = await api.as_user().post(f"{GOALS}/{goal['id']}/drop", json={})

        assert response.status_code == 404


class TestNoProgress:
    async def test_a_goal_without_progress_in_its_year_is_marked(self, api):
        assert (await add(api.client))["no_progress"] is True

    async def test_any_progress_removes_the_mark(self, api):
        goal = await add(api.client)

        assert (await put_month(api.client, goal, 3, 1))["no_progress"] is False

    async def test_the_starting_amount_is_no_progress(self, api):
        assert (await add(api.client, starting_amount=4))["no_progress"] is True

    async def test_a_goal_of_a_later_year_is_not_marked(self, api):
        assert (await add(api.client, year=2027))["no_progress"] is False

    async def test_a_step_done_is_progress(self, api):
        goal = await add(api.client, type="steps", steps=["One", "Two"], target=None)
        assert goal["no_progress"] is True

        step = goal["steps"][0]
        ticked = (await api.client.patch(f"{GOALS}/{goal['id']}/steps/{step['id']}", json={"done": True})).json()

        assert ticked["no_progress"] is False

    async def test_a_monthly_goal_needs_an_amount_in_a_month(self, api):
        goal = await add(api.client, type="monthly", target=12)
        assert goal["no_progress"] is True

        assert (await put_month(api.client, goal, 3, 1))["no_progress"] is False

    async def test_an_average_needs_a_value_in_a_month(self, api):
        goal = await add(api.client, type="average", target=60, direction="at_most", format="duration")
        assert goal["no_progress"] is True

        assert (await put_month(api.client, goal, 3, 50))["no_progress"] is False


class TestPastYear:
    async def test_a_past_goal_neither_achieved_nor_dropped_is_not_achieved_and_has_no_pace(self, api):
        api.set_today(date(2025, 6, 1))
        await add(api.client, year=2025)
        api.set_today(date(2026, 3, 15))

        goal = (await listed(api.client, 2025))[0]

        assert goal["not_achieved"] is True
        assert goal["pace"] is None

    async def test_an_achieved_past_goal_is_not_marked(self, api):
        api.set_today(date(2025, 6, 1))
        await add(api.client, year=2025, target=3, starting_amount=3)
        api.set_today(date(2026, 3, 15))

        assert (await listed(api.client, 2025))[0]["not_achieved"] is False

    async def test_a_goal_of_the_current_year_is_not_marked(self, api):
        assert (await add(api.client))["not_achieved"] is False
