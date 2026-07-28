import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node tests/fixtures/langgraph-server.mjs',
      port: 2124,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm --filter @langgraph-view/server dev',
      port: 3030,
      reuseExistingServer: true,
    },
    {
      command: 'pnpm --filter @langgraph-view/web dev',
      port: 5173,
      reuseExistingServer: true,
    },
  ],
});
