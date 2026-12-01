import { defineConfig, devices } from '@playwright/test';

/**
 * Port of the preview server. Override with PW_PORT when several worktrees run e2e at
 * the same time (e.g. PW_PORT=4174 npm run test:e2e). An already-running server is only
 * reused when PW_REUSE_SERVER=1, so a run never tests another worktree's build by accident.
 */
const PORT = Number(process.env['PW_PORT'] ?? 4173);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: {
    command: `LA_DEMO=1 npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: process.env['PW_REUSE_SERVER'] === '1',
    timeout: 120_000,
  },
});
