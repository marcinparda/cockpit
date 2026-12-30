---
title: Smoke, contract, performance and flaky - tests by purpose
pubDate: 2026-12-30
tags: [testing]
---

> This is part 2 of a 5-part series about testing in real production apps. In [part 1](/blog/test-types-and-what-they-are-not) we sorted tests by scope (unit, integration, e2e). Today: the *purpose* axis. Testing is a tool, not a goal, so for every kind of test I'll try to say what it is for and, just as important, what it is not for.

## Problem

Friday, 16:45. The pipeline is green: 1,800 unit tests, 120 integration tests, 40 e2e tests. The deploy goes out. At 16:50 support writes on Slack: "the site shows a white page".

What happened? A missing environment variable in production. Every single test ran before the deploy, on CI or on staging, where the variable existed. No test looked at production after the deploy and checked "does the deployed thing start at all".

The suite was big and it still missed the most basic question. Not because the tests were bad, but because none of them had *that purpose*. A test's scope tells you how much of the system runs. Its purpose tells you what question it answers. Different questions, different tests.

![The pipeline from commit to production with the question each kind of test answers](./images/testing-02-pipeline.png)

This is one possible layout, not a rule. The point is that each purpose has its natural place.

## Smoke tests

**Smoke test answers one question: is the thing alive at all?** The name comes from hardware: switch the device on and see if smoke comes out. It is small, very fast, shallow and runs right after a deploy (and often on every PR against a preview environment).

```ts
import { test, expect } from '@playwright/test';

test('@smoke home page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('@smoke API health endpoint is up', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
});
```

The important part is *where* you run them: against the deployed app, not against localhost. Take the address from an environment variable:

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: { baseURL: process.env.BASE_URL },
});
```

```bash
BASE_URL=https://example.com npx playwright test --grep @smoke
```

The `@smoke` tag picks which tests to run: the smoke suite is usually a *selection* of other tests, not a separate framework.

**What it gives you:** let's go back to that Friday. With a smoke test as the last step of the pipeline, the heading never shows up and the run goes red right after the deploy. You know about it before support does, and you know where to look, because you've just deployed it. What happens next depends on your setup:

- **Manual rollback.** The pipeline tells the team, someone brings the previous version back. The simplest option, and already worth having: the outage is shorter, because nobody waits for the first angry customer.
- **Automatic rollback.** A red smoke test brings the previous version back by itself. Users may see the white page for a moment, but nobody has to sit at the keyboard on Friday at 16:50.
- **Smoke before the switch.** The new version starts next to the old one, with the production configuration. Smoke tests run against it, and the traffic is switched only when they are green. Users never see the white page, but your hosting has to support it.

**What it is not:**
- Not a test of correctness. "The page renders" says nothing about the prices being right.
- Not a small copy of your whole e2e suite. If your smoke suite takes 20 minutes, it's not a smoke suite anymore, it's an e2e suite with a nice name.
- Not a replacement for monitoring. It checks one moment, monitoring watches all of them.
- Not prevention on its own. After the deploy it only detects the failure. The rollback, or the check before the switch, is what protects your users.

**Tradeoff:** a smoke test is cheap, but its value is binary. It's great for the Friday story above and useless for subtle bugs.

## Regression tests

**Regression test answers: did something that used to work stop working?** Usually it's a test written *after* a bug was found, to make sure the same bug never comes back.

Notice that "regression" is a purpose, not a scope. A regression test can be a unit test (a function returned a wrong value on empty input) or an e2e test (checkout broke when the cart had a discounted item). The scope depends on where the bug was easiest to reproduce.

**What it is not:** it's not "all the tests we run again before a release". People call re-running the whole suite "regression testing", and it's a fair use of the word, but then every test is a regression test and the word stops saying anything. Here I mean the narrower thing: a test that exists *because of a specific bug*.

I'll spend a whole section on this one in part 5, because I think it's the best return on investment you can get from a test.

## Performance tests

**Performance test answers: how does the system behave under load?** And "performance test" is a family, not a single thing:

- **Load test**: expected traffic. "Can we handle 200 users on Black Friday?"
- **Stress test**: more than expected. "What breaks first and how?"
- **Soak test**: moderate load for hours. "Does memory grow until we crash on day three?"

I'm simplifying here. The [k6 classification](https://grafana.com/docs/k6/latest/testing-guides/test-types/) has more types, for example a **spike test** (a sudden, short jump in traffic) and a **breakpoint test** (raise the load until the system gives up). They are more specific, and that's a step deeper into performance testing than I want to go in this article.

```ts
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 50, // 50 virtual users at the same time
  duration: '2m',
  thresholds: {
    http_req_failed: ['rate<0.01'], // less than 1% errors
    http_req_duration: ['p(95)<500'], // 95% of requests under 500 ms
  },
};

export default function () {
  const response = http.get('https://staging.example.com/api/products');
  check(response, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

(This is [k6](https://k6.io/); recent versions run TypeScript scripts directly.)

**What it is not:**
- Not a unit-level benchmark. "This function takes 3 ms" is useful, but it's not how the whole system behaves with a database, a network and 50 people at once.
- Not meaningful on a laptop or on an environment that looks nothing like production. A load test against a tiny staging database tells you about the tiny staging database.
- Not something to run on every commit. It's slow, noisy and expensive. Schedule it nightly, or before big releases.

**Tradeoff:** they need a realistic environment and realistic data, and those are exactly the things teams don't have. If you can't have them, you may get more value from monitoring real traffic than from a synthetic test that lies to you.

## Contract tests

**Contract test answers: do these two sides still agree on the shape of their conversation?** Typically a frontend and a backend, or two microservices.

The failure it prevents: the backend team renames `price` to `priceInCents`, their tests are green, the frontend tests are green (they use a mocked response with the old name), and production is red.

The full, serious version is *consumer-driven contract testing* (the tool most people know is [Pact](https://pact.io/)): the consumer records what it expects from the provider, and the provider's pipeline verifies that it still delivers it. A lightweight version, good enough for a monorepo, is a shared schema that both sides use:

```ts
// contracts/product.ts - shared by frontend and backend
import { z } from 'zod';

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  priceInCents: z.number().int(),
});
export type Product = z.infer<typeof productSchema>;

// backend test: the real response must match the contract
it('GET /products/:id returns a product matching the contract', async () => {
  const response = await app.inject({ method: 'GET', url: '/products/mug' });
  expect(() => productSchema.parse(response.json())).not.toThrow();
});

// frontend test: the mocked response is typed with the same contract
const productFixture: Product = { id: 'mug', name: 'Mug', priceInCents: 1500 };
```

If the backend renames the field, its test fails. If someone renames or removes a field in the schema, TypeScript type checking configured on CI (`tsc --noEmit`) breaks the frontend fixture. Nobody had to start two services.

**What it is not:**
- Not a test of the provider's *business logic*. The contract says "price is a number", not "the price is correct".
- Not a test of the two sides working together. They never talk to each other, each one is checked separately against the contract. "Contract" is the purpose, not the scope, so the provider side can still be an integration test (for example when the endpoint above reads from a real database).
- Not necessary for a single app where the frontend and backend deploy together every time. It pays off when teams or release cycles are separate.

## Flaky tests (it is not a type)

I promised this one. **Flaky test is a test that sometimes passes and sometimes fails on the same code.** Notice: flaky is a *property* a test can have, not a purpose. Any test of any scope can be flaky, e2e tests most often because they have the most moving parts.

A classic cause is guessing how long something takes:

```ts
// Flaky: passes when the server is fast, fails when it's slow
test('shows the order after saving', async ({ page }) => {
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(500);
  expect(await page.getByText('Order saved').isVisible()).toBe(true); // checks once, no retry
});

// Stable: waits for the condition, not for the clock
test('shows the order after saving', async ({ page }) => {
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Order saved')).toBeVisible(); // retries until timeout
});
```

Other usual suspects: tests sharing data (order of execution matters), real clocks and random values, and third parties.

**What it is not:** it's not "the CI is just like that". And it's not solved by retries. A retry button hides the problem, and after a month nobody trusts a red build anymore, which is the point where your test suite stops working as a safety net.

**What to do about it:**
- Treat a flaky test as a bug, because it is one: either in the test or in the app (sometimes it's a real race condition the test found!).
- Playwright can mark tests that passed only on retry as "flaky" in its report. Use retries as a *detector*, not as a cure.
- If you can't fix it today, quarantine it: take it out of the blocking pipeline, but keep it visible and give it an owner and a deadline. A quarantine without a deadline is just a graveyard.

**Tradeoff:** deleting a flaky test is a legitimate option. If it's low value and expensive to stabilize, it may be the right call. Remember, tests are a tool.

## Other names you will meet

Some words show up all the time. Quick map, without the deep dive:

- **Sanity test**: a smaller, narrower smoke test after a specific change ("did my fix at least do something?").
- **Acceptance test**: checks that the system does what the business asked for. A *purpose*, and often implemented as e2e tests.
- **Snapshot test**: compares an output with a stored copy. It's more of a technique than a type, and I'll be critical of it in part 4.
- **Mutation testing**: tests your tests. I'll mention it in part 4 too.

## Summary

Scope tells you how much of the system a test runs. Purpose tells you what question the test answers: smoke (is it alive), regression (did the old bug return), performance (how does it behave under load), contract (do two sides still agree). Flaky isn't a type, it's a disease a test can catch, and the cure is fixing it, quarantining it with a deadline or deleting it. You don't need all of them, you need the ones that answer questions your project is actually afraid of.

That's all. I hope you enjoyed this article. Thanks for reading!

**Here's an addon for you.** A brief summary of the article. You can use it to create flashcards (e.g. in Anki).

### Which axis describes why a test exists?

Purpose (smoke, regression, performance, contract), as opposed to scope (unit, integration, e2e).

### What is a smoke test?

A small, fast, shallow test that checks if the deployed system is alive at all.

### What is a smoke test not?

A test of correctness, a copy of the whole e2e suite, or a replacement for monitoring.

### How can you select smoke tests in Playwright?

Tag them (e.g. `@smoke`) and run `playwright test --grep @smoke`.

### What is a regression test?

A test written because of a specific bug, to make sure it never comes back.

### Is "regression" a scope or a purpose?

A purpose. A regression test can be a unit, integration or e2e test.

### What is a load test?

A performance test with expected traffic.

### What is a stress test?

A performance test with more load than expected, to see what breaks first and how.

### What is a soak test?

A performance test with moderate load for hours, to find leaks and slow degradation.

### Why are performance tests on a tiny staging environment misleading?

They measure the staging environment, not production.

### What is a contract test?

A test that checks that two sides (e.g. frontend and backend) still agree on the shape of their communication.

### What is consumer-driven contract testing?

The consumer records what it expects from the provider, and the provider's pipeline verifies it still delivers it (e.g. Pact).

### What is a contract test not?

A test of the provider's business logic, or a test of the two sides working together. Each side is checked separately against the contract.

### What is a flaky test?

A test that sometimes passes and sometimes fails on the same code.

### Is flaky a type of test?

No. It's a property that a test of any type can have.

### Why are retries a bad cure for flaky tests?

They hide the problem, and people stop trusting a red build.

### What should you do with a flaky test you can't fix today?

Quarantine it with an owner and a deadline, or delete it if its value is low.
