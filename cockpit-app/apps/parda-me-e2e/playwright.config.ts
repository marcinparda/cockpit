import { defineConfig, devices } from '@playwright/test';

const siteUrl = 'http://localhost:4300';
const ci = !!process.env['CI'];

/**
 * parda.me journeys. The site has no API: `serve.sh` prerenders it from `fixtures/content` and
 * serves the output from the production nginx config in Docker. Nothing is faked, so only the
 * `e2e` tier exists (docs/standards/testing/test-writing.md#test-tiers).
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: siteUrl,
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
      command: './serve.sh',
      url: `${siteUrl}/about`,
      reuseExistingServer: !ci,
      timeout: 300_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
  ],
});
