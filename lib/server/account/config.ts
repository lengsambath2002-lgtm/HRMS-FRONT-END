import 'server-only';
import { env } from '../env';

/**
 * The app.auth.* / app.plan.* / app.company.* settings of application.properties, read from the
 * environment (Spring's relaxed names: app.auth.otp-ttl-minutes -> APP_AUTH_OTP_TTL_MINUTES).
 * Defaults are the ones in application.properties.example.
 */
function int(name: string, def: number): number {
  const v = process.env[name];
  if (v == null || v.trim() === '') return def;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

export const authConfig = {
  /** app.auth.max-failed-attempts */
  get maxFailedAttempts() {
    return int('APP_AUTH_MAX_FAILED_ATTEMPTS', 5);
  },
  /** app.auth.otp-ttl-minutes */
  get otpTtlMinutes() {
    return int('APP_AUTH_OTP_TTL_MINUTES', 5);
  },
  /** app.auth.otp-max-attempts */
  get otpMaxAttempts() {
    return int('APP_AUTH_OTP_MAX_ATTEMPTS', 5);
  },
  /** app.auth.otp-resend-seconds */
  get otpResendSeconds() {
    return int('APP_AUTH_OTP_RESEND_SECONDS', 30);
  },
  /** app.auth.password-change-window-minutes */
  get passwordChangeWindowMinutes() {
    return int('APP_AUTH_PASSWORD_CHANGE_WINDOW_MINUTES', 15);
  },
  /** app.auth.platform-session-hours (PLATFORM_SESSION_HOURS, shared with lib/server/auth.ts) */
  get platformSessionHours() {
    return env.platformSessionHours;
  },
  /** app.auth.google.client-id; empty = Sign in with Google is off */
  get googleClientId() {
    return (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.APP_AUTH_GOOGLE_CLIENT_ID ||
      ''
    ).trim();
  },
  /**
   * app.auth.totp-key, default ${jwt.secret}: the raw text (not base64-decoded), SHA-256'd into the AES key,
   * so authenticator secrets stored by Spring decrypt here when the same value is set.
   */
  get totpKey() {
    return process.env.APP_AUTH_TOTP_KEY || env.jwtSecret;
  },
  /** First-run setup code (Spring printed a random one in the log; serverless instances need a shared one). */
  get setupCode() {
    return (process.env.SETUP_CODE || '').trim();
  }
};

export const planConfig = {
  /** app.plan.trial-days */
  get trialDays() {
    return int('APP_PLAN_TRIAL_DAYS', 30);
  },
  /** app.plan.trial-employee-limit */
  get trialEmployeeLimit() {
    return int('APP_PLAN_TRIAL_EMPLOYEE_LIMIT', 50);
  },
  /** app.company.retention-days */
  get retentionDays() {
    return int('APP_COMPANY_RETENTION_DAYS', 30);
  }
};
