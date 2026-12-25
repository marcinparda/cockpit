import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { holdASeat, logInAs, uniqueName } from "./support";

// An event no other journey holds seats of, so parallel workers cannot take the seat that this one frees.
const EVENT = "Midsummer Symphony";
const GATEWAY = process.env.GATEWAY_URL ?? "http://localhost:8400";

/** Moves the end of the user's hold to three seconds from now: the running expiry loop does the rest. */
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
    const { seats, label } = await holdASeat(page, EVENT);
    const mine = page.getByRole("region", { name: "Your reservations" });

    await shortenHold(page, name);

    await expect(mine.getByText(`${EVENT}, seat ${label}: the hold expired`)).toBeVisible();
    await expect(mine.getByRole("button", { name: `Pay for seat ${label}` })).toHaveCount(0);
    await expect(seats.getByText(`${label}: free`)).toBeVisible();
  });

  test("another user takes the seat after the hold expired", async ({ page, browser }) => {
    const name = uniqueName("fay");
    await logInAs(page, name);
    const { label } = await holdASeat(page, EVENT);
    await shortenHold(page, name);
    await expect(
      page.getByRole("region", { name: "Your reservations" }).getByText(`seat ${label}: the hold expired`),
    ).toBeVisible();

    const otherPage = await (await browser.newContext()).newPage();
    await logInAs(otherPage, uniqueName("gus"));
    await otherPage.getByRole("button", { name: EVENT }).click();
    const seats = otherPage.getByRole("region", { name: `Seats for ${EVENT}` });
    await seats.getByRole("button", { name: `Hold seat ${label}` }).click();

    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    await expect(otherPage.getByRole("region", { name: "Your reservations" }).getByText(`seat ${label}: held`)).toBeVisible();
  });
});
