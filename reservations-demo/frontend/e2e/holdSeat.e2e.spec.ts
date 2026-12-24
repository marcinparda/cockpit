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
});
