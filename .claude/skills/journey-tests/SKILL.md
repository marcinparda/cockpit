---
name: journey-tests
description: Build a change outside-in from its Journeys: one Playwright test per journey path, written first and red, then /tdd cycles until green. Use when an issue's brief or ticket lists Journeys, or the user wants journey, E2E or Mocked E2E tests for a user flow.
---

# Journey Tests

Outside-in build for user journeys. The journey test is the **outer loop**: written first, _red_ until the feature works. `/tdd` cycles are the **inner loop** that build the units underneath it. Tiers, file suffixes and the run commands live in [`docs/standards/testing/test-writing.md`](../../../docs/standards/testing/test-writing.md); read it first.

## 1. Read the Journeys

Take them from the **Journeys** field under Test seams in the issue's Agent Brief (latest one) or ticket body. Each journey has a name, a success path and a failure path. Every path becomes one test.

No Journeys listed: stop here, no journey tests; build with `/tdd`.

Done when each path is listed with its journey name.

## 2. Pick each path's tier

E2E wherever the real stack (App, API, database, Redis) can produce the path. Mocked E2E only for what it can't produce (an API 500, a timeout), faking only that request ([E2E First](../../../docs/standards/testing/test-writing.md#e2e-first)). Name files by tier: `<journey>.e2e.spec.ts` or `<journey>.mocked-e2e.spec.ts`, in the App's `<app>-e2e` project, beside the existing specs.

Done when every path has a tier and a reason when it is Mocked E2E.

## 3. Boot the stack

Every path needs the fresh stack: `make e2e-stack` (it wipes the local dev data volumes; that data is disposable, so run it without asking), seeded by migrations and the seed scripts. Run an App with `make app-e2e APP=<app>` (`PROJECT=e2e` or `PROJECT=mocked-e2e` for one tier; it boots the stack for the Apps that need it). When the App has no `<app>-e2e` project yet, copy the shape of `store-e2e`.

When Playwright reports a missing browser, run `npx playwright install --with-deps chromium` once from `cockpit-app/`.

Missing browsers, a down stack or a stopped Docker are yours to fix: install, boot or start them, then run the tests. Writing journey tests without running them is never an exit. When a fix fails, stop and report the command and its error.

Each test creates the data it needs and never relies on another test's data.

Done when the stack answers and Playwright launches a browser.

## 4. Outer loop

1. Write all the journey tests. Run them: each goes _red_ for the right reason (the missing feature, not a broken selector or a down stack).
2. Pick the first red path. Build what it needs with `/tdd` cycles at the issue's other seams (units, API route tests), keeping the journey test unchanged.
3. Re-run the journey tests after each inner cycle. A path turning _green_ ends its inner loop; move to the next red path.
4. Refactor with every journey test _green_.

Journey tests cover user journeys only, never component variants: those stay in Unit tests.

Done when every journey test is green, in the tier chosen in step 2, and the suite passes on a re-run from a fresh stack.
