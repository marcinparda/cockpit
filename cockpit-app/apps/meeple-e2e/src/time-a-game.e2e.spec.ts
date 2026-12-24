import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

async function openTurnTimer(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Meeple/ }).click();
  const meeple = await popup;
  await meeple.waitForLoadState();
  await meeple
    .getByRole('link', { name: /^Turn timer/ })
    .first()
    .click();
  return meeple;
}

async function startWithThreePlayers(meeple: Page) {
  await meeple.getByRole('button', { name: 'Fewer players' }).click();
  await expect(meeple.getByRole('textbox')).toHaveCount(3);
  await meeple.getByRole('button', { name: 'Start' }).click();
}

test.describe('Time a game', () => {
  test('sets three players, taps through a round and sees the summary', async ({
    page,
  }) => {
    const meeple = await openTurnTimer(page);
    await startWithThreePlayers(meeple);

    const cards = meeple.getByRole('listitem');
    await expect(cards.nth(0)).toHaveAttribute('aria-current', 'true');
    for (const next of [1, 2, 0]) {
      await meeple.waitForTimeout(1100);
      await meeple.getByRole('button', { name: 'End turn' }).click();
      await expect(cards.nth(next)).toHaveAttribute('aria-current', 'true');
    }

    await meeple.getByRole('button', { name: 'End game' }).click();

    await expect(
      meeple.getByRole('heading', { name: 'Game over' }),
    ).toBeVisible();
    for (const name of ['Player 1', 'Player 2', 'Player 3']) {
      await expect(meeple.getByRole('row', { name })).toBeVisible();
    }
    await expect(
      meeple.getByRole('columnheader', { name: 'Average turn' }),
    ).toBeVisible();
  });

  test('taps by accident, undoes it, and the previous clock goes on with the right time', async ({
    page,
  }) => {
    const meeple = await openTurnTimer(page);
    await startWithThreePlayers(meeple);
    const cards = meeple.getByRole('listitem');

    await meeple.waitForTimeout(2100);
    await meeple.getByRole('button', { name: 'End turn' }).click();
    await expect(cards.nth(1)).toHaveAttribute('aria-current', 'true');

    await meeple.getByRole('button', { name: 'Undo' }).click();

    await expect(cards.nth(0)).toHaveAttribute('aria-current', 'true');
    await expect(cards.nth(0)).toContainText(/0:0[2-4]/);
    await expect(cards.nth(1)).toContainText('0:00');
  });
});
