import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

async function openDice(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Meeple/ }).click();
  const meeple = await popup;
  await meeple.waitForLoadState();
  await meeple.getByRole('link', { name: /^Dice/ }).first().click();
  return meeple;
}

test.describe('Roll for Catan', () => {
  test('chooses Cities & Knights, rolls and sees the sum and the roll in the history', async ({
    page,
  }) => {
    const meeple = await openDice(page);
    await meeple.getByRole('checkbox', { name: /Cities/ }).check();
    await meeple.getByRole('button', { name: 'Start' }).click();

    await meeple.getByRole('button', { name: 'Roll the dice' }).click();

    // The dice are flat or thrown in 3D, by the device: the sum and the history hold either way.
    await expect(meeple.getByRole('status', { name: 'Sum' })).toBeVisible({
      timeout: 5_000,
    });
    const history = meeple.getByRole('region', { name: 'Last rolls' });
    await expect(history.getByRole('listitem')).toHaveCount(1);
  });

  test('closes the App in the middle of a game and finds the same history and counts', async ({
    page,
  }) => {
    const meeple = await openDice(page);
    await meeple.getByRole('button', { name: 'Start' }).click();
    for (let i = 1; i <= 3; i++) {
      await meeple.getByRole('button', { name: 'Roll the dice' }).click();
      await expect(
        meeple
          .getByRole('region', { name: 'Last rolls' })
          .getByRole('listitem'),
      ).toHaveCount(i);
    }
    const rolls = meeple
      .getByRole('region', { name: 'Last rolls' })
      .getByRole('listitem');
    const counts = meeple
      .getByRole('list', { name: 'Count of every sum' })
      .getByRole('listitem');
    const history = await rolls.allTextContents();
    const countTexts = await counts.allTextContents();

    await meeple.reload();

    // Software WebGL on a CI runner is slow to start: the page can be busy for a few seconds.
    await expect(rolls).toHaveText(history, { timeout: 20_000 });
    await expect(counts).toHaveText(countTexts);
  });
});
