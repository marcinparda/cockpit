import { expect, test } from "@playwright/test";

const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

test.describe("Log in as an artificial user", () => {
  test("creates users, picks one and sees the events with their seats", async ({ page }) => {
    const first = uniqueName("ada");
    const second = uniqueName("bob");
    await page.goto("/");

    for (const name of [first, second]) {
      await page.getByLabel("Name").fill(name);
      await page.getByRole("button", { name: "Create user" }).click();
      await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    }

    await page.getByRole("button", { name: `Log in as ${first}` }).click();
    await expect(page.getByText(`Logged in as ${first}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Jazz at the Old Harbour" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Midsummer Symphony" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Indie Night" })).toBeVisible();

    await page.getByRole("button", { name: "Midsummer Symphony" }).click();
    const seats = page.getByRole("region", { name: "Seats for Midsummer Symphony" });
    await expect(seats.getByText("A1: reserved")).toBeVisible();
    await expect(seats.getByText("B3: held")).toBeVisible();
    await expect(seats.getByText("C6: free")).toBeVisible();

    await page.getByRole("button", { name: "Switch user" }).click();
    await page.getByRole("button", { name: `Log in as ${second}` }).click();
    await expect(page.getByText(`Logged in as ${second}`)).toBeVisible();
  });

  test("an invalid login returns the user to the user list with a message", async ({ page }) => {
    const name = uniqueName("eve");
    await page.goto("/");
    await page.getByLabel("Name").fill(name);
    await page.getByRole("button", { name: "Create user" }).click();
    await page.getByRole("button", { name: `Log in as ${name}` }).click();
    await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();

    await page.evaluate(() => {
      const key = "reservations-demo-session";
      const session = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...session, token: "not-a-valid-login" }));
    });
    await page.reload();

    await expect(page.getByRole("heading", { name: "Pick a user" })).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("expired or is invalid");
    await expect(page.getByRole("listitem").filter({ hasText: name })).toBeVisible();
  });
});
