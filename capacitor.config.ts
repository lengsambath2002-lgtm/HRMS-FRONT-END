import type { CapacitorConfig } from '@capacitor/cli';

// The app is a WebView that loads the deployed E-HRMS site.
// Change CAP_SERVER_URL to point a build at another deployment.
const serverUrl =
  process.env.CAP_SERVER_URL ?? 'https://hrms-front-end-lac.vercel.app';

const config: CapacitorConfig = {
  appId: 'com.cohr.app',
  appName: 'E-HRMS',
  // Shown only if the site can't be loaded (offline fallback).
  webDir: 'mobile/www',
  server: {
    url: serverUrl,
    cleartext: false
  },
  // Tells the site it is inside the E-HRMS app (lib/appBridge.ts isEmbeddedWebView): no "download the
  // app" button, no browser push, native Google sign-in. Android's "; wv)" alone also works; iOS needs this.
  appendUserAgent: 'CoHRApp',
  ios: {
    contentInset: 'never'
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
