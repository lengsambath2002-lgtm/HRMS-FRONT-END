import 'server-only';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env';
import { renderEmailTemplate, type Model } from './email-templates';

/**
 * Port of auth/service/EmailService (spring-boot-starter-mail + Thymeleaf) on nodemailer.
 * Env: SMTP_HOST, SMTP_PORT (587 = STARTTLS, 465 = TLS), SMTP_USER, SMTP_PASS, MAIL_FROM.
 * Without SMTP_HOST nothing is sent: the call logs a warning and returns (dev, preview deployments).
 * Never logs the message body (it can carry OTP codes or temporary passwords).
 */

let transporter: Transporter | null = null;
function mailer(): Transporter | null {
  if (!env.smtpHost) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      requireTLS: env.smtpPort !== 465 && env.smtpPort !== 25,
      auth: env.smtpUser
        ? { user: env.smtpUser, pass: env.smtpPass }
        : undefined
    });
  }
  return transporter;
}

async function send(
  to: string,
  subject: string,
  content: { text?: string; html?: string }
) {
  const t = mailer();
  if (!t) {
    console.warn(`[email] SMTP_HOST is not set; not sending "${subject}"`);
    return;
  }
  await t.sendMail({
    from: env.mailFrom || undefined,
    to,
    subject,
    ...content
  });
}

/** Plain text email. No address: nothing is sent. Throws when the mail server refuses. */
export async function sendEmail(
  to: string | null | undefined,
  subject: string,
  body: string
): Promise<void> {
  if (to == null || to.trim() === '') return;
  await send(to, subject, { text: body });
}

/**
 * sendEmailAfterCommit: Java sent it on a background thread after the transaction committed and only
 * logged failures. Here: call it AFTER your sql.begin(...) has resolved; it is awaited (Vercel freezes
 * the function after the response) and never throws.
 */
export async function sendEmailAfterCommit(
  to: string | null | undefined,
  subject: string,
  body: string
): Promise<void> {
  if (to == null || to.trim() === '') return;
  try {
    await sendEmail(to, subject, body);
  } catch (e) {
    console.warn(
      `[email] could not send email "${subject}": ${(e as Error)?.message}`
    );
  }
}

/** Alias of the Java background method. */
export const sendEmailInBackground = sendEmailAfterCommit;

/**
 * HTML email from a ported template ("email/device-request-to-hr", ...). appUrl and appAdminUrl
 * default to APP_FRONTEND_URL. Throws "Failed to send HTML email to <to>" when sending fails.
 */
export async function sendHtmlEmail(
  to: string | null | undefined,
  subject: string,
  templateName: string,
  model: Model | null | undefined
): Promise<void> {
  if (to == null || to.trim() === '') return;
  const merged: Model = { ...(model ?? {}) };
  if (!('appUrl' in merged)) merged.appUrl = env.frontendUrl;
  if (!('appAdminUrl' in merged)) merged.appAdminUrl = merged.appUrl;
  const html = renderEmailTemplate(templateName, merged);
  try {
    await send(to, subject, { html });
  } catch (e) {
    const err = new Error('Failed to send HTML email to ' + to);
    (err as any).cause = e;
    throw err;
  }
}
