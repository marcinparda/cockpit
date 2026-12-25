import { expect, test } from "@playwright/test";

const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

async function logInAs(page: import("@playwright/test").Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: `Log in as ${name}` }).click();
  await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();
}

/** Holds the first free seat of Indie Night and returns its label. */
async function holdASeat(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Indie Night" }).click();
  const seats = page.getByRole("region", { name: "Seats for Indie Night" });
  const free = seats.getByRole("button", { name: /^Hold seat / }).first();
  const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");
  await free.click();
  await expect(seats.getByText(`${label}: held`)).toBeVisible();
  return { seats, label };
}

test.describe("Pay for a seat", () => {
  test("pays for a held seat and sees the reservation confirmed without reloading", async ({ page }) => {
    await logInAs(page, uniqueName("nina"));
    const { seats, label } = await holdASeat(page);
    const mine = page.getByRole("region", { name: "Your reservations" });

    await mine.getByRole("button", { name: `Pay for seat ${label}` }).click();

    await expect(mine.getByText(`Indie Night, seat ${label}: confirmed`)).toBeVisible();
    await expect(seats.getByText(`${label}: reserved`)).toBeVisible();
    await expect(mine.getByRole("button", { name: `Pay for seat ${label}` })).toHaveCount(0);
  });
});

test.describe("Payment declined", () => {
  test("a declined payment shows the reason and the seat free again, then the user pays with an accepted card", async ({
    page,
  }) => {
    await logInAs(page, uniqueName("dara"));
    const { seats, label } = await holdASeat(page);
    const mine = page.getByRole("region", { name: "Your reservations" });

    await mine.getByRole("button", { name: `Use a declined card for seat ${label}` }).click();

    await expect(mine.getByText(`Indie Night, seat ${label}: payment failed (The card was declined)`)).toBeVisible();
    await expect(seats.getByText(`${label}: free`)).toBeVisible();

    // The seat is free for everyone again: the same user holds it once more and pays with an accepted card.
    await seats.getByRole("button", { name: `Hold seat ${label}` }).click();
    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    await mine.getByRole("button", { name: `Pay for seat ${label}` }).click();
    await expect(mine.getByText(`Indie Night, seat ${label}: confirmed`)).toBeVisible();
    await expect(seats.getByText(`${label}: reserved`)).toBeVisible();
  });
});
