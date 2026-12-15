import { defineConfig } from '@playwright/test';

// The site as the E-HRMS mobile app shows it: Android WebView user agent, phone-sized touch screen.
// Uses the saved session from the normal e2e run (e2e/.auth/admin.json); no sign-in step here.
//   npx playwright test -c playwright.webview.config.ts
export default defineConfig({
  testDir: './e2e',
  testMatch: /webview\.spec\.ts/,
  timeout: 900_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'e2e-report-webview' }]
  ],
  outputDir: 'e2e-results-webview',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    channel: 'chrome',
    headless: true,
    storageState: 'e2e/.auth/admin.json',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    navigationTimeout: 180_000,
    actionTimeout: 20_000
  }
});
