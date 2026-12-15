import ihttps from '@/lib/api/ihttp';

// The signed-in platform admin's authenticator app (two-factor sign-in)
const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

export const getAuthenticator = () => ihttps.get('v1/auth/totp', auth());
/** A new secret and its otpauth:// link (for the QR code); on only after enableAuthenticator. */
export const setupAuthenticator = () =>
  ihttps.post('v1/auth/totp/setup', {}, auth());
export const enableAuthenticator = (code: string) =>
  ihttps.post('v1/auth/totp/enable', { code }, auth());
export const disableAuthenticator = (code: string) =>
  ihttps.post('v1/auth/totp/disable', { code }, auth());
