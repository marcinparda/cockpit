import { defineConfig, devices } from '@playwright/test';

const storeUrl = 'http://localhost:4205';
const loginUrl = 'http://localhost:4202';
const ci = !!process.env['CI'];

/**
 * Two tiers, told apart by file suffix (docs/standards/testing/test-writing.md#test-tiers).
 * `e2e` needs the API's docker stack (`make e2e-stack`); `mocked-e2e` fakes API responses
 * and runs without it. Select one with `--project=e2e` or `--project=mocked-e2e`.
 *
 * In CI a failure is reported as the failing test and its error: in the log, and as a GitHub
 * annotation on the PR. No traces there, and no video anywhere (Playwright's default is off).
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: storeUrl,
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
      command: 'npx nx serve store',
      url: storeUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
  ],
});
