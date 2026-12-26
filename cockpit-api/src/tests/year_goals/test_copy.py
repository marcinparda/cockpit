"""Route tests of planning a year from an earlier one: which years have goals, and copying goals between years."""

GOALS = "/api/v1/year-goals"


async def add_goal(client, **overrides):
    body = {"year": 2025, "name": "30 films", "target": 30, **overrides}
    return (await client.post(GOALS, json=body)).json()


async def copy(client, goals, from_year=2025, to_year=2026):
    return await client.post(f"{GOALS}/copy", json={"from_year": from_year, "to_year": to_year, "goals": goals})


class TestYearsWithGoals:
    async def test_lists_the_years_that_have_goals_latest_first(self, api):
        await add_goal(api.client, year=2024)
        await add_goal(api.client, year=2025)
        await add_goal(api.client, year=2025, name="Run")

        response = await api.client.get(f"{GOALS}/years")

        assert response.json() == [2025, 2024]

    async def test_a_user_without_goals_has_no_years(self, api):
        assert (await api.client.get(f"{GOALS}/years")).json() == []

    async def test_ignores_the_goals_of_other_users(self, api):
        await add_goal(api.client)

        assert (await api.as_user().get(f"{GOALS}/years")).json() == []


class TestCopyGoals:
    async def test_copies_what_defines_a_goal_but_none_of_its_results(self, api):
        category = (await api.client.post(f"{GOALS}/categories", json={"name": "Culture"})).json()
        source = await add_goal(api.client, unit="films", category_id=category["id"], starting_amount=4)
        await api.client.put(f"{GOALS}/{source['id']}/months/2", json={"amount": 5, "note": "good"})
        await api.client.post(f"{GOALS}/{source['id']}/drop", json={"reason": "bored"})

        response = await copy(api.client, [{"goal_id": source["id"]}])

        assert response.status_code == 201
        [made] = response.json()
        assert (made["year"], made["name"], made["target"], made["unit"]) == (2026, "30 films", 30, "films")
        assert made["category_name"] == "Culture"
        assert (made["months"], made["total"], made["dropped"], made["id"] != source["id"]) == ([], 0, False, True)
        listed = (await api.client.get(GOALS, params={"year": 2026})).json()
        assert [g["id"] for g in listed] == [made["id"]]

    async def test_copies_an_average_with_its_direction_and_format(self, api):
        source = await add_goal(
            api.client, type="average", name="Sleep", target=480, direction="at_least", format="duration"
        )

        [made] = (await copy(api.client, [{"goal_id": source["id"]}])).json()

        assert (made["type"], made["target"], made["direction"], made["format"]) == (
            "average",
            480,
            "at_least",
            "duration",
        )

    async def test_copies_the_names_of_steps_but_not_the_ticks(self, api):
        source = await add_goal(api.client, type="steps", name="Move", target=None, steps=["Pack", "Sell"])
        step = source["steps"][0]
        await api.client.patch(f"{GOALS}/{source['id']}/steps/{step['id']}", json={"done": True})

        [made] = (await copy(api.client, [{"goal_id": source["id"]}])).json()

        assert [(s["name"], s["done_month"]) for s in made["steps"]] == [("Pack", None), ("Sell", None)]
        assert (made["steps_done"], made["achieved"]) == (0, False)

    async def test_changes_a_target_while_copying(self, api):
        source = await add_goal(api.client)

        [made] = (await copy(api.client, [{"goal_id": source["id"], "target": 40}])).json()

        assert made["target"] == 40
        assert (await api.client.get(GOALS, params={"year": 2025})).json()[0]["target"] == 30

    async def test_copies_only_the_goals_chosen(self, api):
        films = await add_goal(api.client)
        await add_goal(api.client, name="Books")
        await add_goal(api.client, name="Runs")
        listed = (await api.client.get(GOALS, params={"year": 2025})).json()
        runs = next(g for g in listed if g["name"] == "Runs")

        response = await copy(api.client, [{"goal_id": films["id"]}, {"goal_id": runs["id"], "target": 50}])

        assert [(g["name"], g["target"]) for g in response.json()] == [("30 films", 30), ("Runs", 50)]

    async def test_adds_to_the_goals_a_year_already_has(self, api):
        await add_goal(api.client, year=2026, name="Existing")
        source = await add_goal(api.client)

        await copy(api.client, [{"goal_id": source["id"]}])

        listed = (await api.client.get(GOALS, params={"year": 2026})).json()
        assert sorted(g["name"] for g in listed) == ["30 films", "Existing"]

    async def test_a_goal_with_the_same_name_is_copied_too(self, api):
        await add_goal(api.client, year=2026)
        source = await add_goal(api.client)

        response = await copy(api.client, [{"goal_id": source["id"]}])

        assert response.status_code == 201
        listed = (await api.client.get(GOALS, params={"year": 2026})).json()
        assert [g["name"] for g in listed] == ["30 films", "30 films"]

    async def test_a_copied_goal_starts_in_the_current_month_of_the_current_year(self, api):
        source = await add_goal(api.client)

        [made] = (await copy(api.client, [{"goal_id": source["id"]}])).json()

        assert made["start_month"] == 3

    async def test_plans_the_next_year_before_it_starts(self, api):
        source = await add_goal(api.client)

        [made] = (await copy(api.client, [{"goal_id": source["id"]}], to_year=2027)).json()

        assert (made["year"], made["start_month"]) == (2027, 1)

    async def test_refuses_a_goal_of_another_year_or_user(self, api):
        elsewhere = await add_goal(api.client, year=2024)
        mine = await add_goal(api.client)

        assert (await copy(api.client, [{"goal_id": elsewhere["id"]}])).status_code == 404
        assert (await copy(api.as_user(), [{"goal_id": mine["id"]}])).status_code == 404

    async def test_refuses_an_invalid_target_and_copies_nothing(self, api):
        good = await add_goal(api.client)
        other = await add_goal(api.client, name="Books")

        response = await copy(api.client, [{"goal_id": good["id"]}, {"goal_id": other["id"], "target": 0}])

        assert response.status_code == 422
        assert (await api.client.get(GOALS, params={"year": 2026})).json() == []

    async def test_refuses_an_empty_choice(self, api):
        assert (await copy(api.client, [])).status_code == 422

    async def test_refuses_copying_a_year_onto_itself(self, api):
        source = await add_goal(api.client)

        assert (await copy(api.client, [{"goal_id": source["id"]}], to_year=2025)).status_code == 422
