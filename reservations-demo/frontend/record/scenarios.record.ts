import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { holdASeat, logInAs, uniqueName } from "../e2e/support";

const MEDIA = fileURLToPath(new URL("../../media", import.meta.url));
const GATEWAY = process.env.GATEWAY_URL ?? "http://localhost:8400";
const SIZE = { width: 1100, height: 760 };
const pause = (page: Page, ms = 1200) => page.waitForTimeout(ms);
const shot = (page: Page, name: string) => page.screenshot({ path: `${MEDIA}/${name}.png` });

/** Moves the end of the user's hold to three seconds from now: the running expiry loop does the rest. */
async function shortenHold(page: Page, name: string) {
  const users = await (await page.request.get(`${GATEWAY}/api/v1/users`)).json();
  const user = users.find((u: { name: string }) => u.name === name);
  execFileSync("docker", [
    "compose", "exec", "-T", "reservations-db", "psql", "-U", "reservations", "-d", "reservations", "-c",
    `UPDATE reservations SET hold_expires_at = now() + interval '3 seconds' WHERE user_id = '${user.id}'`,
  ]);
}

test("record the three scenarios", async ({ browser, baseURL }) => {
  mkdirSync(MEDIA, { recursive: true });
  const context = await browser.newContext({
    viewport: SIZE,
    baseURL,
    recordVideo: { dir: `${MEDIA}/.tmp`, size: SIZE },
  });
  const page = await context.newPage();
  const mine = page.getByRole("region", { name: "Your reservations" });

  // 1. Payment accepted.
  const nina = uniqueName("nina");
  await logInAs(page, nina);
  await pause(page);
  await shot(page, "1-events");
  let { seats, label } = await holdASeat(page, "Indie Night");
  await pause(page);
  await shot(page, "2-seat-held");
  await mine.getByRole("button", { name: `Pay for seat ${label}` }).click();
  await expect(mine.getByText(`Indie Night, seat ${label}: confirmed`)).toBeVisible();
  await expect(seats.getByText(`${label}: reserved`)).toBeVisible();
  await pause(page);
  await shot(page, "3-payment-accepted");

  // 2. Payment declined: the seat is free again.
  ({ seats, label } = await holdASeat(page, "Indie Night"));
  await pause(page);
  await mine.getByRole("button", { name: `Use a declined card for seat ${label}` }).click();
  await expect(mine.getByText(`Indie Night, seat ${label}: payment failed (The card was declined)`)).toBeVisible();
  await expect(seats.getByText(`${label}: free`)).toBeVisible();
  await pause(page);
  await shot(page, "4-payment-declined");

  // 3. Hold expired: the seat is free again.
  ({ seats, label } = await holdASeat(page, "Midsummer Symphony"));
  await pause(page);
  await shortenHold(page, nina);
  await expect(mine.getByText(`Midsummer Symphony, seat ${label}: the hold expired`)).toBeVisible();
  await expect(seats.getByText(`${label}: free`)).toBeVisible();
  await pause(page);
  await shot(page, "5-hold-expired");

  const video = page.video()!;
  await context.close();
  await video.saveAs(`${MEDIA}/recording.webm`);
  await video.delete();
});
