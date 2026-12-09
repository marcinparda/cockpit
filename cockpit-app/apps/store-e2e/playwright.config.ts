import { defineConfig, devices } from '@playwright/test';

const storeUrl = 'http://localhost:4205';
const loginUrl = 'http://localhost:4202';

/**
 * Two tiers, told apart by file suffix (docs/standards/testing/test-writing.md#test-tiers).
 * `e2e` needs the API's docker stack (`make e2e-stack`); `mocked-e2e` fakes API responses
 * and runs without it. Select one with `--project=e2e` or `--project=mocked-e2e`.
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: storeUrl,
    trace: 'on-first-retry',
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
