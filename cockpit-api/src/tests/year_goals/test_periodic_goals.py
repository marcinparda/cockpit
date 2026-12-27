"""Route tests of monthly goals and averages: the REST endpoints, with a controlled date (default 2026-03-15)."""

from datetime import date

import pytest

GOALS = "/api/v1/year-goals"


async def add(client, **overrides):
    body = {"year": 2026, "name": "Workouts", "type": "monthly", "target": 12, **overrides}
    return await client.post(GOALS, json=body)


async def add_average(client, **overrides):
    body = {
        "name": "YouTube",
        "type": "average",
        "target": 60,
        "direction": "at_most",
        "format": "duration",
        **overrides,
    }
    return await add(client, **body)


async def fill(client, goal, month, amount, note=None):
    return await client.put(f"{GOALS}/{goal['id']}/months/{month}", json={"amount": amount, "note": note})


class TestMonthlyGoal:
    async def test_starts_from_zero_every_month_and_plus_one_changes_the_current_month(self, api):
        goal = (await add(api.client)).json()

        first = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()
        api.set_today(date(2026, 4, 2))
        second = (await api.client.get(GOALS, params={"year": 2026})).json()[0]
        assert first["current_value"] == 1
        assert second["current_value"] is None
        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()
        assert [(m["month"], m["amount"]) for m in after["months"]] == [(3, 1), (4, 1)]

    async def test_a_month_succeeds_at_its_target_and_is_never_achieved_as_a_whole(self, api):
        goal = (await add(api.client, target=2)).json()
        await fill(api.client, goal, 3, 1)
        api.set_today(date(2026, 5, 1))
        await fill(api.client, goal, 4, 2)

        listed = (await api.client.get(GOALS, params={"year": 2026})).json()[0]

        assert listed["successful_months"] == 1
        assert listed["achieved"] is False
        assert listed["total"] is None
        assert listed["best_month"] == 4

    async def test_a_month_without_a_record_is_missed_only_once_it_is_over(self, api):
        goal = (await add(api.client, target=2)).json()
        api.set_today(date(2026, 3, 1))
        listed = (await api.client.get(GOALS, params={"year": 2026})).json()[0]
        assert (listed["missed_months"], listed["months_total"]) == (0, 10)

        api.set_today(date(2026, 6, 1))
        listed = (await api.client.get(GOALS, params={"year": 2026})).json()[0]
        assert (listed["missed_months"], listed["successful_months"]) == (3, 0)
        assert goal["start_month"] == 3

    async def test_has_no_starting_amount_and_no_direction(self, api):
        assert (await add(api.client, starting_amount=3)).status_code == 422
        goal = (await add(api.client, direction="at_most")).json()
        assert goal["direction"] is None


class TestAverage:
    async def test_needs_a_direction(self, api):
        assert (await add_average(api.client, direction=None)).status_code == 422

    async def test_the_latest_typed_value_stays(self, api):
        goal = (await add_average(api.client)).json()
        await fill(api.client, goal, 3, 50)
        replaced = (await fill(api.client, goal, 3, 45)).json()
        assert [(m["month"], m["amount"]) for m in replaced["months"]] == [(3, 45)]
        assert replaced["current_value"] == 45

    async def test_plus_one_is_refused(self, api):
        goal = (await add_average(api.client)).json()
        response = await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})
        assert response.status_code == 422

    async def test_a_note_alone_is_refused(self, api):
        goal = (await add_average(api.client)).json()
        response = await api.client.put(f"{GOALS}/{goal['id']}/months/3", json={"amount": None, "note": "hm"})
        assert response.status_code == 422

    @pytest.mark.parametrize(
        ("direction", "value", "succeeds"),
        [("at_most", 60, 1), ("at_most", 61, 0), ("at_least", 60, 1), ("at_least", 59, 0)],
    )
    async def test_success_follows_the_direction(self, api, direction, value, succeeds):
        goal = (await add_average(api.client, direction=direction)).json()
        result = (await fill(api.client, goal, 3, value)).json()
        assert result["successful_months"] == succeeds

    async def test_the_best_month_follows_the_direction(self, api):
        low = (await add_average(api.client, name="low", direction="at_most")).json()
        high = (await add_average(api.client, name="high", direction="at_least")).json()
        for goal in (low, high):
            await fill(api.client, goal, 1, 40)
            await fill(api.client, goal, 2, 90)
        listed = {g["name"]: g for g in (await api.client.get(GOALS, params={"year": 2026})).json()}
        assert (listed["low"]["best_month"], listed["high"]["best_month"]) == (1, 2)

    async def test_times_around_midnight_compare_on_the_clock_face(self, api):
        goal = (await add_average(api.client, year=2025, target=0, format="time", direction="at_most")).json()
        before_midnight = (await fill(api.client, goal, 1, 23 * 60 + 50)).json()
        assert before_midnight["successful_months"] == 1
        after_midnight = (await fill(api.client, goal, 2, 26)).json()
        assert after_midnight["successful_months"] == 1
        assert after_midnight["best_month"] == 1
        assert after_midnight["target"] == 0

    async def test_a_time_of_day_must_be_on_the_clock(self, api):
        assert (await add_average(api.client, target=24 * 60, format="time")).status_code == 422
        goal = (await add_average(api.client, target=510, format="time")).json()
        assert (await fill(api.client, goal, 3, 24 * 60)).status_code == 422

    async def test_a_future_month_is_refused(self, api):
        goal = (await add_average(api.client)).json()
        assert (await fill(api.client, goal, 4, 10)).status_code == 422


class TestChangingType:
    async def test_the_type_can_change_while_there_are_no_results(self, api):
        goal = (await add(api.client)).json()
        response = await api.client.patch(
            f"{GOALS}/{goal['id']}", json={"type": "average", "direction": "at_least", "format": "number"}
        )
        assert response.status_code == 200
        assert response.json()["type"] == "average"

    async def test_the_type_cannot_change_once_there_are_results(self, api):
        goal = (await add(api.client)).json()
        await fill(api.client, goal, 3, 1)
        response = await api.client.patch(f"{GOALS}/{goal['id']}", json={"type": "counter"})
        assert response.status_code == 409

    async def test_the_format_of_an_average_cannot_change_once_there_are_results(self, api):
        goal = (await add_average(api.client)).json()
        await fill(api.client, goal, 3, 50)
        response = await api.client.patch(f"{GOALS}/{goal['id']}", json={"format": "number"})
        assert response.status_code == 409

    async def test_the_target_of_a_goal_with_results_can_change(self, api):
        goal = (await add_average(api.client)).json()
        await fill(api.client, goal, 3, 50)
        response = await api.client.patch(f"{GOALS}/{goal['id']}", json={"target": 45})
        assert response.status_code == 200
        assert response.json()["format"] == "duration"


class TestSuccessfulMonthsOfAGoalStartedLate:
    async def test_a_corrected_month_before_the_start_isnt_counted_against_the_months_of_the_goal(self, api):
        goal = (await add(api.client, target=1)).json()
        await fill(api.client, goal, 1, 5)
        await fill(api.client, goal, 3, 5)

        listed = (await api.client.get(GOALS, params={"year": 2026})).json()[0]

        assert (listed["successful_months"], listed["months_total"]) == (1, 10)
