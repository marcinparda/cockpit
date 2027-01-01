import { expect, type Page } from "@playwright/test";

export const uniqueName = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

export async function logInAs(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByRole("button", { name: `Log in as ${name}` }).click();
  await expect(page.getByText(`Logged in as ${name}`)).toBeVisible();
}

/** The seats region of an event and the label of its first free seat; opens the event first. */
export async function firstFreeSeat(page: Page, eventName = "Indie Night") {
  await page.getByRole("button", { name: eventName }).click();
  const seats = page.getByRole("region", { name: `Seats for ${eventName}` });
  const free = seats.getByRole("button", { name: /^Hold seat / }).first();
  const label = (await free.getAttribute("aria-label"))!.replace("Hold seat ", "");
  return { seats, free, label };
}

/** Holds the first free seat of an event (Indie Night by default) and returns its label. */
export async function holdASeat(page: Page, eventName = "Indie Night") {
  const { seats, free, label } = await firstFreeSeat(page, eventName);
  await free.click();
  await expect(seats.getByText(`${label}: held`)).toBeVisible();
  return { seats, label };
}
