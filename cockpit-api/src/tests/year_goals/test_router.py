"""Route tests of the Year Goals counters: the REST endpoints, with a controlled date."""

from datetime import date

import pytest
from httpx import ASGITransport, AsyncClient

GOALS = "/api/v1/year-goals"


async def add_goal(client, **overrides):
    body = {"year": 2026, "name": "30 films", "target": 30, **overrides}
    return await client.post(GOALS, json=body)


class TestAddGoal:
    async def test_adds_a_counter_with_totals_worked_out(self, api):
        response = await add_goal(api.client, unit="films", starting_amount=4)

        assert response.status_code == 201
        goal = response.json()
        assert (goal["name"], goal["target"], goal["unit"]) == ("30 films", 30, "films")
        assert (goal["total"], goal["achieved"]) == (4, False)

    async def test_remembers_the_current_month_when_planning_the_current_year(self, api):
        goal = (await add_goal(api.client)).json()
        assert goal["start_month"] == 3

    async def test_starts_in_january_when_planning_a_later_year(self, api):
        goal = (await add_goal(api.client, year=2027)).json()
        assert goal["start_month"] == 1

    @pytest.mark.parametrize("body", [{"target": 0}, {"target": -1}, {"name": "  "}, {"starting_amount": -1}])
    async def test_rejects_an_incomplete_goal(self, api, body):
        response = await add_goal(api.client, **body)
        assert response.status_code == 422

    async def test_rejects_a_goal_without_a_target(self, api):
        response = await api.client.post(GOALS, json={"year": 2026, "name": "30 films"})
        assert response.status_code == 422
        assert "target" in response.text

    async def test_a_goal_that_starts_at_its_target_is_achieved(self, api):
        goal = (await add_goal(api.client, target=5, starting_amount=5)).json()
        assert goal["achieved"] is True


class TestCategories:
    async def test_creates_a_category_and_groups_a_goal_under_it(self, api):
        category = (await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})).json()

        goal = (await add_goal(api.client, category_id=category["id"])).json()

        assert goal["category_name"] == "Culture"
        listed = (await api.client.get(f"{GOALS}/categories")).json()
        assert [c["name"] for c in listed] == ["Culture"]

    async def test_a_second_category_with_the_same_name_conflicts(self, api):
        await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})
        response = await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})
        assert response.status_code == 409

    async def test_a_category_created_at_the_same_time_conflicts(self, api):
        api.store.rival = "Culture"
        response = await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})
        assert response.status_code == 409

    async def test_a_goal_cannot_use_another_users_category(self, api):
        category = (await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})).json()
        other = api.as_user()

        response = await add_goal(other, category_id=category["id"])

        assert response.status_code == 404


class TestListGoals:
    async def test_lists_only_the_goals_of_the_year_asked_for(self, api):
        await add_goal(api.client, name="This year")
        await add_goal(api.client, name="Next year", year=2027)

        listed = (await api.client.get(GOALS, params={"year": 2026})).json()

        assert [g["name"] for g in listed] == ["This year"]


class TestBestMonth:
    async def put(self, api, goal, month, amount):
        return (await api.client.put(f"{GOALS}/{goal['id']}/months/{month}", json={"amount": amount})).json()

    async def test_is_the_month_with_the_largest_amount(self, api):
        goal = (await add_goal(api.client)).json()
        await self.put(api, goal, 1, 2)
        await self.put(api, goal, 2, 7)
        after = await self.put(api, goal, 3, 4)

        assert after["best_month"] == 2

    async def test_an_earlier_month_wins_a_tie(self, api):
        goal = (await add_goal(api.client)).json()
        await self.put(api, goal, 1, 5)
        after = await self.put(api, goal, 3, 5)

        assert after["best_month"] == 1

    async def test_is_none_without_progress(self, api):
        goal = (await add_goal(api.client, starting_amount=10)).json()
        assert goal["best_month"] is None

        after = await self.put(api, goal, 2, 0)
        assert after["best_month"] is None

    async def test_ignores_the_starting_amount(self, api):
        goal = (await add_goal(api.client, starting_amount=50)).json()
        after = await self.put(api, goal, 2, 3)

        assert after["best_month"] == 2


class TestProgress:
    async def test_plus_one_adds_to_the_current_month(self, api):
        goal = (await add_goal(api.client)).json()

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()

        assert after["months"] == [{"month": 3, "amount": 1, "note": None}]
        assert (after["total"], after["achieved"]) == (1, False)

    async def test_a_wrong_tap_can_be_undone(self, api):
        goal = (await add_goal(api.client)).json()
        await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": -1})).json()

        assert after["total"] == 0

    async def test_undo_never_goes_below_zero(self, api):
        goal = (await add_goal(api.client)).json()

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": -1})).json()

        assert after["total"] == 0

    async def test_reaching_the_target_makes_the_goal_achieved(self, api):
        goal = (await add_goal(api.client, target=2, starting_amount=1)).json()

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()

        assert (after["total"], after["achieved"]) == (2, True)

    async def test_the_starting_amount_counts_but_is_not_shown_in_any_month(self, api):
        goal = (await add_goal(api.client, starting_amount=10)).json()

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()

        assert after["total"] == 11
        assert after["months"] == [{"month": 3, "amount": 1, "note": None}]

    async def test_a_new_month_adds_a_new_record(self, api):
        goal = (await add_goal(api.client)).json()
        await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})
        api.set_today(date(2026, 4, 2))

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()

        assert after["months"] == [{"month": 3, "amount": 1, "note": None}, {"month": 4, "amount": 1, "note": None}]
        assert after["total"] == 2

    async def test_a_past_year_changes_december(self, api):
        goal = (await add_goal(api.client, year=2025)).json()

        after = (await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).json()

        assert after["months"] == [{"month": 12, "amount": 1, "note": None}]

    async def test_a_year_that_has_not_begun_is_refused(self, api):
        goal = (await add_goal(api.client, year=2027)).json()

        response = await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})

        assert response.status_code == 422
        assert api.store.goals[0].months == []

    async def test_only_plus_or_minus_one_is_accepted(self, api):
        goal = (await add_goal(api.client)).json()
        response = await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 5})
        assert response.status_code == 422


class TestMonth:
    def url(self, goal, month):
        return f"{GOALS}/{goal['id']}/months/{month}"

    async def test_fills_in_a_past_month_and_the_total_follows(self, api):
        goal = (await add_goal(api.client)).json()

        after = (await api.client.put(self.url(goal, 2), json={"amount": 4, "note": "A good month"})).json()

        assert after["months"] == [{"month": 2, "amount": 4, "note": "A good month"}]
        assert after["total"] == 4

    async def test_a_month_can_be_raised_and_lowered_in_place(self, api):
        goal = (await add_goal(api.client)).json()
        await api.client.put(self.url(goal, 2), json={"amount": 4})

        raised = (await api.client.put(self.url(goal, 2), json={"amount": 6})).json()
        lowered = (await api.client.put(self.url(goal, 2), json={"amount": 1})).json()

        assert raised["total"] == 6
        assert lowered["months"] == [{"month": 2, "amount": 1, "note": None}]

    async def test_clearing_a_month_removes_it(self, api):
        goal = (await add_goal(api.client)).json()
        await api.client.put(self.url(goal, 2), json={"amount": 4})

        after = (await api.client.put(self.url(goal, 2), json={"amount": None, "note": None})).json()

        assert after["months"] == []
        assert after["total"] == 0

    async def test_a_note_alone_keeps_the_month_with_no_amount(self, api):
        goal = (await add_goal(api.client)).json()

        after = (await api.client.put(self.url(goal, 2), json={"amount": None, "note": "Was ill"})).json()

        assert after["months"] == [{"month": 2, "amount": 0, "note": "Was ill"}]

    async def test_a_blank_note_is_no_note(self, api):
        goal = (await add_goal(api.client)).json()

        after = (await api.client.put(self.url(goal, 2), json={"amount": 2, "note": "   "})).json()

        assert after["months"][0]["note"] is None

    async def test_the_current_month_can_be_filled_in(self, api):
        goal = (await add_goal(api.client)).json()
        response = await api.client.put(self.url(goal, 3), json={"amount": 2})
        assert response.status_code == 200

    async def test_a_future_month_is_refused(self, api):
        goal = (await add_goal(api.client)).json()

        response = await api.client.put(self.url(goal, 4), json={"amount": 2})

        assert response.status_code == 422
        assert api.store.goals[0].months == []

    async def test_every_month_of_a_future_year_is_refused(self, api):
        goal = (await add_goal(api.client, year=2027)).json()
        response = await api.client.put(self.url(goal, 1), json={"amount": 2})
        assert response.status_code == 422

    async def test_every_month_of_a_past_year_can_be_filled_in(self, api):
        goal = (await add_goal(api.client, year=2025)).json()
        response = await api.client.put(self.url(goal, 12), json={"amount": 2})
        assert response.status_code == 200

    @pytest.mark.parametrize("path,body", [("0", {"amount": 1}), ("13", {"amount": 1}), ("2", {"amount": -1})])
    async def test_rejects_a_bad_month_or_amount(self, api, path, body):
        goal = (await add_goal(api.client)).json()
        response = await api.client.put(f"{GOALS}/{goal['id']}/months/{path}", json=body)
        assert response.status_code == 422

    async def test_another_users_goal_is_a_404(self, api):
        goal = (await add_goal(api.client)).json()
        other = api.as_user()
        response = await other.put(self.url(goal, 2), json={"amount": 2})
        assert response.status_code == 404


class TestEditAndDelete:
    async def test_edits_a_goal_at_any_time_of_the_year(self, api):
        goal = (await add_goal(api.client)).json()
        await api.client.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})

        response = await api.client.patch(
            f"{GOALS}/{goal['id']}", json={"name": "40 films", "target": 40, "unit": "films", "starting_amount": 2}
        )

        edited = response.json()
        assert (edited["name"], edited["target"], edited["unit"]) == ("40 films", 40, "films")
        assert edited["total"] == 3
        assert edited["start_month"] == 3

    async def test_a_null_target_is_rejected(self, api):
        goal = (await add_goal(api.client)).json()
        response = await api.client.patch(f"{GOALS}/{goal['id']}", json={"target": None})
        assert response.status_code == 422

    async def test_a_blank_name_is_rejected(self, api):
        goal = (await add_goal(api.client)).json()
        response = await api.client.patch(f"{GOALS}/{goal['id']}", json={"name": "   "})
        assert response.status_code == 422

    async def test_deletes_a_goal(self, api):
        goal = (await add_goal(api.client)).json()

        response = await api.client.delete(f"{GOALS}/{goal['id']}")

        assert response.status_code == 204
        assert (await api.client.get(GOALS, params={"year": 2026})).json() == []


class TestPrivacy:
    async def test_a_user_cannot_see_another_users_goals(self, api):
        await add_goal(api.client)
        other = api.as_user()

        assert (await other.get(GOALS, params={"year": 2026})).json() == []

    async def test_a_user_cannot_change_or_delete_another_users_goal(self, api):
        goal = (await add_goal(api.client)).json()
        other = api.as_user()

        assert (await other.patch(f"{GOALS}/{goal['id']}", json={"name": "x"})).status_code == 404
        assert (await other.post(f"{GOALS}/{goal['id']}/progress", json={"delta": 1})).status_code == 404
        assert (await other.delete(f"{GOALS}/{goal['id']}")).status_code == 404
        assert len(api.store.goals) == 1


class TestAccess:
    async def test_unauthenticated_requests_are_refused(self, mock_db):
        from src.core.database import get_db
        from src.main import app

        async def _get_db():
            yield mock_db

        app.dependency_overrides[get_db] = _get_db
        try:
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                response = await client.get(GOALS, params={"year": 2026})
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 401
