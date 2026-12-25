import { expect, test } from '@playwright/test';
import { logInOnDashboard } from './login';

const PERMISSIONS_URL = '**/api/v1/authorization/user-permissions/me';

test.describe('Open Year Goals without access', () => {
  test('a User without year_goals:read is told they have no access', async ({
    page,
  }) => {
    await logInOnDashboard(page);

    // The seeded admin holds the Permission and the stack can't take it away: only this response is faked.
    await page.route(PERMISSIONS_URL, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: '00000000-0000-4000-8000-000000000001',
            feature_id: '00000000-0000-4000-8000-000000000002',
            action_id: '00000000-0000-4000-8000-000000000003',
            feature: {
              id: '00000000-0000-4000-8000-000000000002',
              name: 'habits',
            },
            action: {
              id: '00000000-0000-4000-8000-000000000003',
              name: 'read',
            },
          },
        ]),
      }),
    );

    await page.goto('/');

    await expect(page.getByText('No access', { exact: true })).toBeVisible();
    await expect(
      page.getByText(/You have no access to Year Goals/),
    ).toBeVisible();
    await expect(page.getByText('No goals yet')).toHaveCount(0);
  });
});
