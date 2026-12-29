/** Sign-in, session, the signed-in user and company basics. */
import { fail, ok, route } from '../core';
import { applyCompany, companySettings } from '../org-data';
import { save, table } from '../db';
import {
  COMPANY,
  DATA_SCOPE,
  DEMO_PASSWORD,
  PERMISSIONS,
  ROLE_NAMES,
  loginUserDto,
  me,
  people,
  personByLogin,
  sessionDto
} from '../people';

const signIn = ({ body }: any) => {
  const p = personByLogin(body?.userId);
  if (!p || !p.demo || String(body?.password ?? '') !== DEMO_PASSWORD)
    return fail(
      400,
      `Wrong ID or password. Demo accounts use the password ${DEMO_PASSWORD}.`
    );
  return ok(sessionDto(p), 'Signed in successfully.');
};
route('POST', '/v1/auth/credentials', signIn, { open: true });
route(
  'POST',
  '/v1/auth/google',
  () =>
    fail(
      400,
      'Google sign-in is not available in the demo. Use a demo account.'
    ),
  {
    open: true
  }
);
route(
  'POST',
  '/v1/auth/send-otp',
  () => ok(null, 'Code sent (demo: use 123456).'),
  { open: true }
);
route(
  'POST',
  '/v1/auth/verify',
  ({ body }) => {
    const p = personByLogin(body?.userId) || people()[0];
    return ok(sessionDto(p), 'Signed in successfully.');
  },
  { open: true }
);
route(
  'POST',
  '/v1/auth/forgot-password',
  () => ok(null, 'A code was sent (demo: use 123456).'),
  { open: true }
);
route('POST', '/v1/auth/otp-confirm', () => ok({ valid: true }), {
  open: true
});
route(
  'POST',
  '/v1/auth/reset-password',
  () => ok(null, 'Password changed (demo: the password stays Demo@1234).'),
  { open: true }
);
route(
  'PUT',
  '/v1/auth/new-password',
  () => ok(null, 'Password changed (demo).'),
  { open: true }
);
route('GET', '/v1/empl/account/:userId', ({ params }) =>
  ok({ exists: !!personByLogin(params.userId), synced: true })
);
route(
  'GET',
  '/v1/company/lookup/*',
  () => ok({ id: COMPANY.id, name: COMPANY.name, code: COMPANY.code }),
  { open: true }
);

route('GET', '/v1/session', ({ userId }) => sessionDto(me(userId)));
route('POST', '/v1/session', ({ userId }) => sessionDto(me(userId)));
route('DELETE', '/v1/session', () => ok(null, 'Signed out.'));
route('POST', '/v1/auth/logout', () => ok(null, 'Signed out.'));

route('GET', '/summary/logInUser', ({ userId }) =>
  ok(loginUserDto(me(userId)), 'Get user login successfully')
);
route('GET', '/v1/me/access', ({ userId }) => {
  const p = me(userId);
  return {
    roleId: p.roleId,
    roleName: ROLE_NAMES[p.baseRole],
    baseRole: p.baseRole,
    permissions: PERMISSIONS[p.baseRole],
    dataScope: DATA_SCOPE[p.baseRole],
    platformAdmin: !!p.platformAdmin
  };
});
route('GET', '/admin/user_management/get/roles', ({ userId }) =>
  ok([me(userId).baseRole], 'Get roles successfully')
);
route('GET', '/v1/company/me', () => ({
  id: COMPANY.id,
  name: COMPANY.name,
  code: COMPANY.code,
  status: COMPANY.status,
  plan: 'TRIAL',
  employeeLimit: 50,
  // demo trial ends in 10 days, so HR sees the notice
  trialEndsAt: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
  activeEmployeeCount: people().filter((p) => p.activeStatus !== 'N').length
}));
route(
  'GET',
  '/v1/company/branding',
  () => {
    // saved branding (PUT in admin.ts) lives in the companySettings table
    applyCompany();
    const saved = companySettings();
    return {
      id: COMPANY.id,
      name: COMPANY.name,
      code: COMPANY.code,
      logo: saved.logo ?? null,
      icon: saved.icon ?? null,
      brandColor: COMPANY.brandColor,
      defaultHourSetId: COMPANY.defaultHourSetId,
      googleDomains: saved.googleDomains ?? []
    };
  },
  { open: true }
);
route('GET', '/v1/setup/status', () => ({
  setupRequired: false, // same field as the real GET /v1/setup/status
  completed: true,
  steps: []
}));
// The demo company is already set up; a direct visit to /setup gets a clear answer instead of a silent no-op.
route('POST', '/v1/setup', () =>
  fail(409, 'The demo company is already set up. Sign in with a demo account.')
);

// Authenticator app (demo: any 6-digit code works; the demo sign-in itself has no second step)
const twoFa = () =>
  table<{ enabled: boolean }>('auth.totp', () => ({ enabled: false }));
const sixDigits = (body: any) => /^\d{6}$/.test(String(body?.code ?? ''));
route('GET', '/v1/auth/totp', () => ({ enabled: twoFa().enabled }));
route('POST', '/v1/auth/totp/setup', () => ({
  secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  otpauthUri:
    'otpauth://totp/E-HRMS:demo?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=E-HRMS&algorithm=SHA1&digits=6&period=30'
}));
const setTwoFa =
  (enabled: boolean) =>
  ({ body }: any) => {
    if (!sixDigits(body)) return fail(400, 'The code is not correct.');
    twoFa().enabled = enabled;
    save('auth.totp');
    return ok({ enabled });
  };
route('POST', '/v1/auth/totp/enable', setTwoFa(true));
route('POST', '/v1/auth/totp/disable', setTwoFa(false));
route(
  'POST',
  '/v1/auth/totp/verify',
  ({ body }) => {
    const p = personByLogin(body?.userId) || people()[0];
    return ok(sessionDto(p), 'Signed in successfully.');
  },
  { open: true }
);
