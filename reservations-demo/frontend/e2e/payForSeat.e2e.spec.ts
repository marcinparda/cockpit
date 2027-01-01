import { expect, test } from "@playwright/test";
import { holdASeat, logInAs, uniqueName } from "./support";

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
  test("a declined payment shows the reason and the seat free again", async ({ page }) => {
    await logInAs(page, uniqueName("dara"));
    const { seats, label } = await holdASeat(page);
    const mine = page.getByRole("region", { name: "Your reservations" });

    await mine.getByRole("button", { name: `Use a declined card for seat ${label}` }).click();

    await expect(mine.getByText(`Indie Night, seat ${label}: payment failed (The card was declined)`)).toBeVisible();
    await expect(seats.getByText(`${label}: free`)).toBeVisible();
  });

  test("after a decline the user holds the seat again, pays with an accepted card and sees it confirmed", async ({ page }) => {
    await logInAs(page, uniqueName("dora"));
    const { seats, label } = await holdASeat(page);
    const mine = page.getByRole("region", { name: "Your reservations" });
    await mine.getByRole("button", { name: `Use a declined card for seat ${label}` }).click();
    await expect(seats.getByText(`${label}: free`)).toBeVisible();

    // The seat is free for everyone again: the same user holds it once more and pays with an accepted card.
    await seats.getByRole("button", { name: `Hold seat ${label}` }).click();
    await expect(seats.getByText(`${label}: held`)).toBeVisible();
    await mine.getByRole("button", { name: `Pay for seat ${label}` }).click();

    await expect(mine.getByText(`Indie Night, seat ${label}: confirmed`)).toBeVisible();
    await expect(seats.getByText(`${label}: reserved`)).toBeVisible();
  });
});
