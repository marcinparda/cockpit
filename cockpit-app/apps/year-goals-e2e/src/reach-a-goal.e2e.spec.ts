import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

/** Signs in on the Dashboard and opens Year Goals from its Tile. */
async function openYearGoals(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Year Goals/ }).click();
  const yearGoals = await popup;
  await yearGoals.waitForLoadState();
  return yearGoals;
}

/** Plans a counter of two and lands on the Year page. */
async function planCounter(yearGoals: Page, name: string): Promise<void> {
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByLabel('Name', { exact: true }).fill(name);
  await yearGoals.getByLabel('Target').fill('2');
  await yearGoals.getByRole('button', { name: 'Add goal' }).click();
  await expect(
    yearGoals.getByRole('button', { name: `Edit ${name}` }),
  ).toBeVisible();
  await yearGoals
    .getByRole('link', { name: 'Year', exact: true })
    .first()
    .click();
}

async function deleteGoal(yearGoals: Page, name: string): Promise<void> {
  // Leave no goal behind: the other journeys share this User's data.
  await yearGoals.getByRole('link', { name: 'Plan the year' }).first().click();
  await yearGoals.getByRole('button', { name: `Delete ${name}` }).click();
  await yearGoals.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(yearGoals.getByText('No goals planned')).toBeVisible();
}

test.describe('Reach a goal', () => {
  test('the last +1 plays the celebration with the goal name, once', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await planCounter(yearGoals, 'Two films');

    const plusOne = yearGoals.getByRole('button', {
      name: '+1 Two films',
      exact: true,
    });
    await plusOne.click();
    await expect(yearGoals.getByRole('img', { name: '1 of 2' })).toBeVisible();
    await expect(yearGoals.getByRole('status')).toHaveCount(0);

    await plusOne.click();
    await expect(yearGoals.getByRole('status')).toHaveText(
      'Goal reached: Two films',
    );
    await expect(yearGoals.getByText('Achieved')).toBeVisible();

    // Not again after a reload.
    await yearGoals.reload();
    await expect(yearGoals.getByText('Achieved')).toBeVisible();
    await expect(yearGoals.getByRole('status')).toHaveCount(0);

    await deleteGoal(yearGoals, 'Two films');
  });

  test('with reduced motion the goal shows as achieved and nothing moves', async ({
    page,
  }) => {
    const yearGoals = await openYearGoals(page);
    await yearGoals.emulateMedia({ reducedMotion: 'reduce' });
    await planCounter(yearGoals, 'Two books');

    const plusOne = yearGoals.getByRole('button', {
      name: '+1 Two books',
      exact: true,
    });
    await plusOne.click();
    await plusOne.click();

    await expect(yearGoals.getByText('Achieved')).toBeVisible();
    await expect(yearGoals.getByTestId('progress-pop')).toHaveCount(0);
    // Nothing moves: no keyframe animation (pop, confetti, banner) and no transition of a
    // position or of the ring's progress. A colour fade on a pressed button isn't motion, and
    // on a slow runner it can still be running here. Listed, so a failure says what moved.
    const moving = await yearGoals.evaluate(() =>
      document
        .getAnimations()
        .filter(
          (a) =>
            !(a instanceof CSSTransition) ||
            /transform|translate|scale|rotate|stroke-dashoffset/.test(
              a.transitionProperty,
            ),
        )
        .map((a) => {
          const target = (a.effect as KeyframeEffect | null)?.target;
          const name =
            a instanceof CSSTransition
              ? a.transitionProperty
              : a instanceof CSSAnimation
                ? a.animationName
                : a.id;
          return `${name} on ${target?.tagName.toLowerCase()}.${target?.className}`;
        }),
    );
    expect(moving).toEqual([]);

    await deleteGoal(yearGoals, 'Two books');
  });
});
