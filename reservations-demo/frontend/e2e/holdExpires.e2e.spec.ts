import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

const GATEWAY = process.env.GATEWAY_URL ?? "http://localhost:8400";
const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

async function logInAs(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: `Log in as ${name}` }).click();
  await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();
}

/** Holds the first free seat of Indie Night and returns its label. */
async function holdASeat(page: Page) {
  await page.getByRole("button", { name: "Indie Night" }).click();
  const seats = page.getByRole("region", { name: "Seats for Indie Night" });
  const free = seats.getByRole("button", { name: /^Hold seat / }).first();
  const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");
  await free.click();
  await expect(seats.getByText(`${label}: held`)).toBeVisible();
  return { seats, label };
}

/** Shortens the user's hold to a few seconds, as a short HOLD_SECONDS would have made it. */
async function shortenHold(page: Page, name: string) {
  const users = await (await page.request.get(`${GATEWAY}/api/v1/users`)).json();
  const user = users.find((u: { name: string }) => u.name === name);
  execFileSync("docker", [
    "compose", "exec", "-T", "reservations-db", "psql", "-U", "reservations", "-d", "reservations", "-c",
    `UPDATE reservations SET hold_expires_at = now() + interval '3 seconds' WHERE user_id = '${user.id}'`,
  ]);
}

test.describe("Hold expires", () => {
  test("a user who does not pay in time sees the hold expired and the seat free", async ({ page }) => {
    const name = uniqueName("ela");
    await logInAs(page, name);
    const { seats, label } = await holdASeat(page);
    const mine = page.getByRole("region", { name: "Your reservations" });

    await shortenHold(page, name);

    await expect(mine.getByText(`Indie Night, seat ${label}: the hold expired`)).toBeVisible();
    await expect(mine.getByRole("button", { name: `Pay for seat ${label}` })).toHaveCount(0);
    await expect(seats.getByText(`${label}: free`)).toBeVisible();
  });

  test("another user takes the seat after the hold expired", async ({ page, browser }) => {
    const name = uniqueName("fay");
    await logInAs(page, name);
    const { label } = await holdASeat(page);
    await shortenHold(page, name);
    await expect(
      page.getByRole("region", { name: "Your reservations" }).getByText(`seat ${label}: the hold expired`),
    ).toBeVisible();

    const otherPage = await (await browser.newContext()).newPage();
    await logInAs(otherPage, uniqueName("gus"));
    await otherPage.getByRole("button", { name: "Indie Night" }).click();
    const seats = otherPage.getByRole("region", { name: "Seats for Indie Night" });
    await seats.getByRole("button", { name: `Hold seat ${label}` }).click();

    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    await expect(otherPage.getByRole("region", { name: "Your reservations" }).getByText(`seat ${label}: held`)).toBeVisible();
  });
});
