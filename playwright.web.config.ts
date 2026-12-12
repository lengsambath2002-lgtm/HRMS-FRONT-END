import { defineConfig } from '@playwright/test';

// The website on a computer: e2e/web-audit.spec.ts against the running dev servers (:3000, :8088).
export default defineConfig({
  testDir: './e2e',
  testMatch: 'web-audit.spec.ts',
  timeout: 120_000,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'e2e-report-web' }]
  ],
  outputDir: 'e2e-results-web',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    storageState: 'e2e/.auth/admin.json',
    navigationTimeout: 90_000,
    actionTimeout: 20_000
  }
});
