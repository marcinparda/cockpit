import { expect, test } from "@playwright/test";

const GATEWAY = process.env.GATEWAY_URL ?? "http://localhost:8400";
const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

async function logInAs(page: import("@playwright/test").Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: `Log in as ${name}` }).click();
  await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();
}

test.describe("Hold a seat", () => {
  test("picks a free seat and sees the hold with its remaining time", async ({ page }) => {
    await logInAs(page, uniqueName("hana"));
    await page.getByRole("button", { name: "Indie Night" }).click();
    const seats = page.getByRole("region", { name: "Seats for Indie Night" });
    const free = seats.getByRole("button", { name: /^Hold seat / }).first();
    const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");

    await free.click();

    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    const mine = page.getByRole("region", { name: "Your reservations" });
    await expect(mine.getByText(new RegExp(`Indie Night, seat ${label}: held, \\d+:\\d\\d left`))).toBeVisible();
  });

  test("a seat taken a moment earlier shows a message and the updated seats", async ({ page, request }) => {
    await logInAs(page, uniqueName("ivo"));
    await page.getByRole("button", { name: "Midsummer Symphony" }).click();
    const seats = page.getByRole("region", { name: "Seats for Midsummer Symphony" });
    const free = seats.getByRole("button", { name: /^Hold seat / }).first();
    const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");

    // Someone else takes the seat after the page loaded it as free.
    const other = await (await request.post(`${GATEWAY}/api/v1/users`, { data: { name: uniqueName("jan") } })).json();
    const { token } = await (await request.post(`${GATEWAY}/api/v1/sessions`, { data: { user_id: other.id } })).json();
    const auth = { Authorization: `Bearer ${token}` };
    const events = await (await request.get(`${GATEWAY}/api/v1/events`, { headers: auth })).json();
    const event = events.find((e: { name: string }) => e.name === "Midsummer Symphony");
    const list = await (await request.get(`${GATEWAY}/api/v1/events/${event.id}/seats`, { headers: auth })).json();
    const seat = list.find((s: { label: string }) => s.label === label);
    expect((await request.post(`${GATEWAY}/api/v1/reservations`, { data: { seat_id: seat.id }, headers: auth })).status()).toBe(201);

    await free.click();

    await expect(page.getByRole("status")).toContainText(`Seat ${label} was just taken`);
    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    await expect(seats.getByRole("button", { name: `Hold seat ${label}` })).toHaveCount(0);
  });

  /** Holds back the first hold request until the returned function is called; later ones pass through. */
  async function delayFirstHold(page: import("@playwright/test").Page) {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let isFirst = true;
    await page.route("**/api/v1/reservations", async (route) => {
      if (route.request().method() === "POST" && isFirst) {
        isFirst = false;
        await released;
      }
      await route.continue();
    });
    return release;
  }

  test("two holds in a row both show as held when the first one answers last", async ({ page }) => {
    await logInAs(page, uniqueName("kaja"));
    const releaseFirstHold = await delayFirstHold(page);
    await page.getByRole("button", { name: "Indie Night" }).click();
    const seats = page.getByRole("region", { name: "Seats for Indie Night" });
    const free = seats.getByRole("button", { name: /^Hold seat / });
    await expect(free.nth(1)).toBeVisible();
    const [first, second] = await free.evaluateAll((buttons) =>
      buttons.slice(0, 2).map((button) => button.getAttribute("aria-label")!.replace("Hold seat ", "")),
    );

    await seats.getByRole("button", { name: `Hold seat ${first}` }).click();
    await seats.getByRole("button", { name: `Hold seat ${second}` }).click();
    await expect(seats.getByText(`${second}: held`)).toBeVisible();
    releaseFirstHold();

    await expect(seats.getByText(`${first}: held`)).toBeVisible();
    await expect(seats.getByText(`${second}: held`)).toBeVisible();
  });

  test("a hold that answers after another event was opened changes nothing there", async ({ page }) => {
    await logInAs(page, uniqueName("lena"));
    const releaseFirstHold = await delayFirstHold(page);
    await page.getByRole("button", { name: "Indie Night" }).click();
    await page.getByRole("button", { name: /^Hold seat / }).first().click();
    await page.getByRole("button", { name: "Midsummer Symphony" }).click();
    const seats = page.getByRole("region", { name: "Seats for Midsummer Symphony" });
    await expect(seats.getByRole("listitem").first()).toBeVisible();
    // Seat labels are the same for every event, so a wrong reload shows in the requests, not in the page.
    const seatReloads: string[] = [];
    page.on("request", (sent) => {
      if (sent.url().endsWith("/seats")) seatReloads.push(sent.url());
    });
    // The page refreshes the events last, after any seat reload.
    const eventsRefreshed = page.waitForResponse("**/api/v1/events");
    releaseFirstHold();
    await eventsRefreshed;

    await expect(page.getByRole("region", { name: "Your reservations" }).getByText(/Indie Night, seat/)).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
    expect(seatReloads).toEqual([]);
  });

  test("an older refresh that answers last does not bring back the old number of free seats", async ({ page }) => {
    await logInAs(page, uniqueName("mira"));
    const event = page.getByRole("listitem").filter({ hasText: /^Indie Night .* free seats$/ });
    const freeSeats = async () => Number((await event.innerText()).match(/(\d+) free seats/)![1]);
    const before = await freeSeats();
    await page.getByRole("button", { name: "Indie Night" }).click();
    const seats = page.getByRole("region", { name: "Seats for Indie Night" });
    let releaseRefresh = () => {};
    const released = new Promise<void>((resolve) => (releaseRefresh = resolve));
    const firstRefreshRead = new Promise<void>((firstRead) => {
      let isFirst = true;
      page.route("**/api/v1/events", async (route) => {
        if (!isFirst) return route.continue();
        isFirst = false;
        const response = await route.fetch();
        firstRead();
        await released;
        await route.fulfill({ response });
      });
    });

    await seats.getByRole("button", { name: /^Hold seat / }).first().click();
    await firstRefreshRead;
    await seats.getByRole("button", { name: /^Hold seat / }).first().click();
    await expect.poll(freeSeats).toBe(before - 2);
    const olderAnswered = page.waitForResponse("**/api/v1/events");
    releaseRefresh();
    await (await olderAnswered).finished();
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));

    expect(await freeSeats()).toBe(before - 2);
  });
});
