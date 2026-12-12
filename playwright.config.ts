import { defineConfig } from '@playwright/test';

// Runs against the already-running dev servers (Next.js :3000, Spring Boot :8088) using the installed Chrome.
export default defineConfig({
  testDir: './e2e',
  // these have their own configs (computer audit, Android WebView, phone browser): see test:e2e:all
  testIgnore: [/web-audit\.spec\.ts/, /webview\.spec\.ts/],
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  outputDir: 'e2e-results',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    storageState: 'e2e/.auth/admin.json',
    screenshot: 'only-on-failure',
    navigationTimeout: 90_000,
    actionTimeout: 20_000
  }
});
