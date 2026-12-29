/** @type {import('next').NextConfig} */
const imageDomains = process.env.NEXT_PUBLIC_IMAGE_DOMAINS?.split(',') || [];

// Auth, OTP, sessions and sign-up requests are served by the HRMS backend.
// API_URL is the backend's API base (e.g. http://localhost:8088/api); the auth client
// calls paths like /api/v1/auth/credentials, so it needs the origin without the /api suffix.
const backendOrigin = (process.env.API_URL || '').replace(/\/api\/?$/, '');

// Old addresses kept for bookmarks and links. Redirecting here (before React loads) instead of calling
// redirect() in a page: in Next 14.2 that sometimes fails on a full page load with "Rendered more hooks
// than during the previous render" inside the app router.
const ops = (from, area) => [
  // ?tab=<x> on the old page becomes the sub-tab in Settings
  {
    source: from,
    has: [{ type: 'query', key: 'tab', value: '(?<sub>.+)' }],
    destination: `/admin/snp?tab=${area}&sub=:sub`,
    permanent: false
  },
  { source: from, destination: `/admin/snp?tab=${area}`, permanent: false }
];
const oldPages = [
  // placeholder index pages that were removed
  // old attendance detail page (it crashed and nothing linked to it)
  {
    source: '/summary/details/:type',
    destination: '/summary/attendance',
    permanent: false
  },
  // My leave / My overtime: the same lists are the tabs of My requests
  {
    source: '/summary/leave',
    destination: '/requests?doc=leave',
    permanent: false
  },
  {
    source: '/summary/overtime',
    destination: '/requests?doc=overtime',
    permanent: false
  },
  // leave / overtime approval pages: now the Approve inbox filtered by kind
  {
    source: '/admin/leavems',
    destination: '/admin/requests?doc=leave',
    permanent: false
  },
  {
    source: '/admin/otms',
    destination: '/admin/requests?doc=overtime',
    permanent: false
  },
  {
    source: '/admin/overtime',
    destination: '/admin/requests?doc=overtime',
    permanent: false
  },
  {
    source: '/admin/editleavems',
    destination: '/admin/requests?doc=leave',
    permanent: false
  },
  {
    source: '/admin/leave',
    destination: '/admin/requests?doc=leave',
    permanent: false
  },
  {
    source: '/admin/leave/:id',
    destination: '/admin/requests?doc=leave',
    permanent: false
  },
  {
    source: '/admin/org',
    destination: '/admin/organization',
    permanent: false
  },
  ...ops('/admin/attendance-ops', 'attendance'),
  ...ops('/admin/leave-ops', 'leave'),
  ...ops('/admin/overtime-ops', 'overtime'),
  {
    source: '/admin/leavebalances',
    destination: '/admin/snp?tab=leave&sub=balances',
    permanent: false
  },
  {
    source: '/admin/sdw',
    destination: '/admin/snp?tab=leave&sub=entitlements',
    permanent: false
  },
  {
    source: '/admin/roles',
    destination: '/admin/snp?tab=roles',
    permanent: false
  },
  {
    source: '/admin/ums',
    destination: '/admin/employees?tab=accounts',
    permanent: false
  },
  { source: '/admin/holiday', destination: '/calendar', permanent: false },
  {
    source: '/summary/calendardep',
    destination: '/calendar',
    permanent: false
  },
  {
    source: '/admin/addOT',
    destination: '/summary/overtime',
    permanent: false
  },
  {
    source: '/summary/leavems',
    destination: '/admin/requests?doc=leave',
    permanent: false
  },
  // the old check-in popup address
  { source: '/attendance-scan', destination: '/checkin', permanent: false }
];

const nextConfig = {
  // a second dev server (e.g. demo mode next to the normal one) needs its own build folder
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async redirects() {
    return oldPages;
  },
  env: {
    apiUrl: backendOrigin,
    API_URL: process.env.API_URL,
    SYSTEM_ENV: process.env.SYSTEM_ENV ?? '0',
    LOCAL_API_URL: process.env.LOCAL_API_URL,
    NEXT_PUBLIC_IMAGE_DOMAINS: process.env.NEXT_PUBLIC_IMAGE_DOMAINS,
    NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL || '',
    // Sign in with Google (public OAuth client ID; the backend verifies the ID token)
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
    NEXT_PUBLIC_FIREBASE_VAPID_KEY: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    NEXT_PUBLIC_COMPANY_LAN: process.env.COMPANY_LAN,
    // Mobile app links shown in the "Mobile App" popup
    NEXT_PUBLIC_APP_STORE_URL: process.env.NEXT_PUBLIC_APP_STORE_URL,
    NEXT_PUBLIC_PLAY_STORE_URL: process.env.NEXT_PUBLIC_PLAY_STORE_URL,
    NEXT_PUBLIC_COMPANY_LAN2: process.env.COMPANY_LAN2,
    // Demo mode: answer every API call from lib/mock (no backend). Set NEXT_PUBLIC_MOCK=1.
    NEXT_PUBLIC_MOCK: process.env.NEXT_PUBLIC_MOCK || ''
  },
  images: {
    domains: imageDomains,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
        port: '',
        pathname: '**'
      }
    ]
  },
  typescript: {
    ignoreBuildErrors: true
  },
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx']
};

module.exports = nextConfig;
