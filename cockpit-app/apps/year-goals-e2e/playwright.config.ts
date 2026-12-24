import { defineConfig, devices } from '@playwright/test';

const yearGoalsUrl = 'http://localhost:4210';
const loginUrl = 'http://localhost:4202';
const dashboardUrl = 'http://localhost:4203';
const ci = !!process.env['CI'];

/**
 * Two tiers, told apart by file suffix (docs/standards/testing/test-writing.md#test-tiers).
 * Both need the API's docker stack (`make e2e-stack`): `mocked-e2e` fakes only the one response
 * the stack can't produce. Select one with `--project=e2e` or `--project=mocked-e2e`.
 * CI settings: docs/standards/testing/test-writing.md#running-journey-tests.
 *
 * One worker: every test signs in as the same seeded admin, and Today's x/y count and the
 * reminder setting are per user, so parallel tests would change each other's numbers.
 * The browser runs in UTC, the zone the API's "today" uses, so a log made for "today" is today
 * for both.
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: false,
  workers: 1,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: yearGoalsUrl,
    timezoneId: 'UTC',
    trace: ci ? 'off' : 'on-first-retry',
  },
  projects: [
    {
      name: 'e2e',
      testMatch: '**/*.e2e.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mocked-e2e',
      testMatch: '**/*.mocked-e2e.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npx nx serve login',
      url: loginUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
    {
      command: 'npx nx serve cockpit',
      url: dashboardUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
    {
      command: 'npx nx serve year-goals',
      url: yearGoalsUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
  ],
});
