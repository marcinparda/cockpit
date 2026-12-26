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
  test('chooses Cities & Knights, rolls three dice and sees the roll in the history', async ({
    page,
  }) => {
    const meeple = await openDice(page);
    await meeple.getByRole('checkbox', { name: /Cities/ }).check();
    await meeple.getByRole('button', { name: 'Start' }).click();

    await meeple.getByRole('button', { name: 'Roll the dice' }).click();

    await expect(
      meeple.getByRole('img', { name: /^Yellow die/ }),
    ).toBeVisible();
    await expect(meeple.getByRole('img', { name: /^Red die/ })).toBeVisible();
    await expect(meeple.getByRole('img', { name: /^Event die/ })).toBeVisible();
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
    const history = await meeple
      .getByRole('region', { name: 'Last rolls' })
      .innerText();
    const counts = await meeple
      .getByRole('list', { name: 'Count of every sum' })
      .innerText();

    await meeple.reload();

    await expect(meeple.getByRole('region', { name: 'Last rolls' })).toHaveText(
      history,
    );
    await expect(
      meeple.getByRole('list', { name: 'Count of every sum' }),
    ).toHaveText(counts);
  });
});
