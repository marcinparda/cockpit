import { defineConfig, devices } from '@playwright/test';

const meepleUrl = 'http://localhost:4209';
const dashboardUrl = 'http://localhost:4203';
const loginUrl = 'http://localhost:4202';
const ci = !!process.env['CI'];

/**
 * One tier: `e2e`, against the API's docker stack (`make e2e-stack`), at phone size.
 * Docs: docs/standards/testing/test-writing.md#test-tiers.
 *
 * Meeple is served from its build, not the dev server: only the build has the service worker
 * the offline journey needs. `NODE_ENV=development` keeps the build on the dev URLs
 * (`environments.ts` picks them by `import.meta.env.PROD`).
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: meepleUrl,
    trace: ci ? 'off' : 'on-first-retry',
  },
  projects: [
    {
      name: 'e2e',
      testMatch: '**/*.e2e.spec.ts',
      use: { ...devices['Pixel 7'] },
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
      command:
        'NODE_ENV=development npx vite build --mode development --config apps/meeple/vite.config.mts && npx vite preview --config apps/meeple/vite.config.mts --port 4209 --strictPort',
      url: meepleUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 180_000,
    },
  ],
});
