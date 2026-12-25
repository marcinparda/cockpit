import { defineConfig, devices } from '@playwright/test';

const yearGoalsUrl = 'http://localhost:4210';
const loginUrl = 'http://localhost:4202';
const dashboardUrl = 'http://localhost:4203';
const ci = !!process.env['CI'];

/**
 * Only the `e2e` tier (docs/standards/testing/test-writing.md#test-tiers); it needs the API's
 * docker stack (`make e2e-stack`).
 * CI settings: docs/standards/testing/test-writing.md#running-journey-tests.
 *
 * Both tests sign in as the same seeded admin, so they run on one worker.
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
