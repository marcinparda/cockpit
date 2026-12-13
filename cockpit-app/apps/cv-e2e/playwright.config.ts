import { defineConfig, devices } from '@playwright/test';

const cvUrl = 'http://localhost:4204';
const loginUrl = 'http://localhost:4202';
const ci = !!process.env['CI'];

/**
 * Two tiers, told apart by file suffix (docs/standards/testing/test-writing.md#test-tiers).
 * Both need the API's docker stack (`make e2e-stack`): `mocked-e2e` fakes only the one response
 * the stack can't produce. Select one with `--project=e2e` or `--project=mocked-e2e`.
 * CI settings: docs/standards/testing/test-writing.md#running-journey-tests.
 *
 * One worker: every preset lives in one registry entry the CV App reads, changes and writes back
 * whole, so two tests creating or archiving presets at once would drop each other's presets.
 */
export default defineConfig({
  testDir: './src',
  fullyParallel: false,
  workers: 1,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: cvUrl,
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
      command: 'npx nx serve cv',
      url: cvUrl,
      reuseExistingServer: true,
      cwd: '../..',
      timeout: 120_000,
    },
  ],
});
