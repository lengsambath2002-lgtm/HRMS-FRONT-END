import { defineConfig } from '@playwright/test';

// The website in a phone's normal browser (Chrome on Android), not the E-HRMS app: same screens as
// the WebView run, plus what only a browser gets (Mobile App download, web push).
//   npx playwright test -c playwright.mobileweb.config.ts
process.env.PHONE_BROWSER = '1';

export default defineConfig({
  testDir: './e2e',
  testMatch: /webview\.spec\.ts/,
  timeout: 900_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'e2e-report-mobileweb' }]
  ],
  outputDir: 'e2e-results-mobileweb',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    channel: 'chrome',
    headless: true,
    storageState: 'e2e/.auth/admin.json',
    // Chrome on Android: no "; wv" and no CoHRApp, so the site knows it is not inside the app
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    navigationTimeout: 180_000,
    actionTimeout: 20_000
  }
});
