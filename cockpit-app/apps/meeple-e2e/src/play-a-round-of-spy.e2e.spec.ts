import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

async function openSpy(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Meeple/ }).click();
  const meeple = await popup;
  await meeple.waitForLoadState();
  await meeple.getByRole('link', { name: /^Spy/ }).first().click();
  return meeple;
}

test.describe('Play a round of Spy', () => {
  test('sets five players, everyone sees their role, and the reveal shows the word and the spy', async ({
    page,
  }) => {
    const meeple = await openSpy(page);
    await meeple.getByLabel('Number of players').fill('5');
    await meeple.getByRole('button', { name: 'Start' }).click();

    let word = '';
    for (let i = 1; i <= 5; i++) {
      await meeple.getByRole('button', { name: `I am player ${i}` }).click();
      const card = meeple.getByRole('button', {
        name: 'Hold to see your role',
      });
      const box = (await card.boundingBox())!;
      await meeple.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await meeple.mouse.down();
      const role = meeple.getByTestId('role');
      await expect(role).toBeVisible();
      const text = (await role.textContent()) ?? '';
      if (!/spy/i.test(text)) word = text;
      await meeple.mouse.up();
      await expect(role).toBeHidden();
      await meeple.getByRole('button', { name: 'Hide and pass on' }).click();
    }

    await meeple.getByRole('button', { name: 'Reveal' }).click();
    await expect(meeple.getByTestId('revealed-word')).toHaveText(word);
    await expect(meeple.getByTestId('revealed-spies')).toContainText(
      /Player \d/,
    );
  });

  test('tries to set too many spies and sees the allowed maximum', async ({
    page,
  }) => {
    const meeple = await openSpy(page);
    await meeple.getByLabel('Number of players').fill('5');
    await meeple.getByLabel('Number of spies').fill('3');

    await expect(meeple.getByRole('alert')).toHaveText(
      'At most 2 spies with 5 players.',
    );
    await expect(meeple.getByRole('button', { name: 'Start' })).toBeDisabled();
  });
});
