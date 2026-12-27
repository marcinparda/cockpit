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

test.describe('Roll in 3D', () => {
  test('taps and sees the dice stop on the result shown as the sum', async ({
    page,
  }) => {
    const meeple = await openDice(page);
    await meeple.getByRole('button', { name: 'Start' }).click();

    await meeple.getByRole('button', { name: 'Roll the dice' }).click();

    const sum = meeple.getByRole('status', { name: 'Sum' });
    await expect(sum).toBeVisible({ timeout: 5_000 });
    const [yellow, red] = (
      await meeple
        .getByRole('region', { name: 'Last rolls' })
        .getByRole('listitem')
        .first()
        .innerText()
    )
      .split('=')[0]
      .split('+')
      .map(Number);
    await expect(sum).toHaveText(new RegExp(`^${yellow + red}`));
    await expect(
      meeple.getByRole('radiogroup', { name: 'Dice style' }),
    ).toBeVisible();
    await expect(meeple.locator('canvas')).toBeVisible();

    await meeple.getByRole('radio', { name: 'Ink' }).click();
    await expect(meeple.getByRole('radio', { name: 'Ink' })).toBeChecked();
    await expect(
      meeple.getByRole('region', { name: 'Last rolls' }).getByRole('listitem'),
    ).toHaveCount(1);
  });

  test('on a device without 3D support the roll works in 2D', async ({
    page,
  }) => {
    // The App opens in a new tab: the script goes on the context so that tab gets it.
    await page.context().addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type.startsWith('webgl') || type === 'experimental-webgl')
          return null;
        return (getContext as (...a: unknown[]) => unknown).call(
          this,
          type,
          ...rest,
        );
      } as typeof getContext;
    });
    const meeple = await openDice(page);
    await meeple.getByRole('button', { name: 'Start' }).click();

    await meeple.getByRole('button', { name: 'Roll the dice' }).click();

    await expect(
      meeple.getByRole('img', { name: /^Yellow die/ }),
    ).toBeVisible();
    await expect(meeple.getByRole('img', { name: /^Red die/ })).toBeVisible();
    await expect(
      meeple.getByRole('radiogroup', { name: 'Dice style' }),
    ).toHaveCount(0);
  });
});
