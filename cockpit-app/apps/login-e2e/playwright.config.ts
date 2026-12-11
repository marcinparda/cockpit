import { defineConfig, devices } from '@playwright/test';

const loginUrl = 'http://localhost:4202';
const ci = !!process.env['CI'];

/**
 * Magic link journeys. The API is mocked (Playwright route interception), so no docker stack is
 * needed: only the Login dev server. Only the `mocked-e2e` tier exists
 * (docs/standards/testing/test-writing.md#test-tiers).
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: loginUrl,
    trace: ci ? 'off' : 'on-first-retry',
  },
  projects: [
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
  ],
});
