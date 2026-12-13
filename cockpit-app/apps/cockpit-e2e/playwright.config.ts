import { defineConfig, devices } from '@playwright/test';

const cockpitUrl = 'http://localhost:4203';
const loginUrl = 'http://localhost:4202';
const ci = !!process.env['CI'];

/**
 * Two tiers, told apart by file suffix (docs/standards/testing/test-writing.md#test-tiers).
 * Both need the API's docker stack (`make e2e-stack`): `mocked-e2e` fakes only the one response
 * the stack can't produce. Select one with `--project=e2e` or `--project=mocked-e2e`.
 * CI settings: docs/standards/testing/test-writing.md#running-journey-tests.
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: cockpitUrl,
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
      url: cockpitUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
  ],
});
