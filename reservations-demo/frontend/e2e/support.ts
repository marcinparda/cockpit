import { expect, type Page } from "@playwright/test";

export const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export async function logInAs(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: `Log in as ${name}` }).click();
  await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();
}

/** Holds the first free seat of an event (Indie Night by default) and returns its label. */
export async function holdASeat(page: Page, eventName = "Indie Night") {
  await page.getByRole("button", { name: eventName }).click();
  const seats = page.getByRole("region", { name: `Seats for ${eventName}` });
  const free = seats.getByRole("button", { name: /^Hold seat / }).first();
  const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");
  await free.click();
  await expect(seats.getByText(`${label}: held`)).toBeVisible();
  return { seats, label };
}
