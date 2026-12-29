/**
 * The Thymeleaf templates of HRMS-BACK-END/src/main/resources/templates/email/ as TS functions that
 * produce the same HTML Thymeleaf rendered (th:* attributes removed, th:text escaped, th:if dropped
 * elements). Every interpolated value is HTML-escaped. Rendered with renderEmailTemplate(name, model).
 */

export type Model = Record<string, unknown>;

/** HTML-escape like Thymeleaf's th:text (&, <, >, ", '). */
export function esc(v: unknown): string {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
/** th:text of a single variable: null renders as nothing. */
const txt = (v: unknown) => (v == null ? '' : esc(v));
/** String concatenation in a Thymeleaf expression: null becomes "null" (String.valueOf). */
const str = (v: unknown) => String(v);
/** th:href value (escaped for an attribute). */
const attr = (v: unknown) => (v == null ? '' : esc(v));
/** Thymeleaf truthiness: null, false, "false", "off", "no", 0 are false; everything else (even "") true. */
function truthy(v: unknown): boolean {
  if (v == null || v === false) return false;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string')
    return !['false', 'off', 'no'].includes(v.toLowerCase());
  return true;
}

/** templates/email/device-approved-to-user.html */
function deviceApprovedToUser(m: Model): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>E-HRMS - Device approved</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background: #f5f5f5; }
        .container { max-width: 560px; margin: 24px auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); overflow: hidden; }
        .header { background: linear-gradient(135deg, #059669 0%, #047857 100%); color: #fff; padding: 20px 24px; }
        .header h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
        .content { padding: 24px; }
        .greeting { margin-bottom: 16px; font-size: 1rem; }
        .message { margin-bottom: 20px; color: #475569; }
        .card { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 16px; margin-bottom: 16px; }
        .row { display: flex; margin-bottom: 8px; }
        .label { font-weight: 600; color: #64748b; min-width: 100px; }
        .value { color: #0f172a; }
        .footer { padding: 16px 24px; background: #f1f5f9; font-size: 0.875rem; color: #64748b; }
        .cta-wrap { margin: 20px 0; text-align: center; }
        .btn-cta { display: inline-block; padding: 12px 24px; background: #4F46E5; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .link-cta { color: #4F46E5; text-decoration: underline; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>E-HRMS – Your device has been approved</h1>
        </div>
        <div class="content">
            <p class="greeting">Dear <span>${txt(m.userFullName)}</span>,</p>
            <p class="message">Your mobile device registration has been <strong>approved by HR</strong>.</p>
            <div class="card">
                <div class="row"><span class="label">Device ID:</span><span class="value">${txt(
                  m.deviceId
                )}</span></div>
                <div class="row"><span class="label">OS:</span><span class="value">${esc(
                  str(m.osType) + ' ' + str(m.osVersion)
                )}</span></div>
                <div class="row"><span class="label">Model:</span><span class="value">${txt(
                  m.model
                )}</span></div>
                <div class="row"><span class="label">Status:</span><span class="value">${txt(
                  m.status
                )}</span></div>
            </div>
            <p class="message">You can now use E-HRMS on this device.</p>
            <div class="cta-wrap">
                <a href="${attr(
                  m.appUrl
                )}" class="btn-cta" target="_blank">Open E-HRMS</a>
            </div>
            ${
              truthy(m.appUrl)
                ? `<p class="message">Or open in browser / mobile app: <a href="${attr(
                    m.appUrl
                  )}" class="link-cta" target="_blank">${txt(m.appUrl)}</a></p>`
                : ''
            }
        </div>
        <div class="footer">
            Best regards,<br/>E-HRMS System
        </div>
    </div>
</body>
</html>
`;
}

/** templates/email/device-request-to-hr.html */
function deviceRequestToHr(m: Model): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>E-HRMS - New device pending approval</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background: #f5f5f5; }
        .container { max-width: 560px; margin: 24px auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); overflow: hidden; }
        .header { background: linear-gradient(135deg, #4F46E5 0%, #1d4ed8 100%); color: #fff; padding: 20px 24px; }
        .header h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
        .content { padding: 24px; }
        .greeting { margin-bottom: 16px; font-size: 1rem; }
        .message { margin-bottom: 20px; color: #475569; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-bottom: 16px; }
        .row { display: flex; margin-bottom: 8px; }
        .label { font-weight: 600; color: #64748b; min-width: 120px; }
        .value { color: #0f172a; }
        .footer { padding: 16px 24px; background: #f1f5f9; font-size: 0.875rem; color: #64748b; }
        .cta-wrap { margin: 20px 0; text-align: center; }
        .btn-cta { display: inline-block; padding: 12px 24px; background: #4F46E5; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .link-cta { color: #4F46E5; text-decoration: underline; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>E-HRMS – New device pending approval</h1>
        </div>
        <div class="content">
            <p class="greeting">Dear HR Admin,</p>
            <p class="message">A new mobile device has been registered and is <strong>pending your approval</strong>.</p>
            <div class="card">
                <div class="row"><span class="label">User:</span><span class="value">${esc(
                  str(m.userFullName) + ' (ID: ' + str(m.userId) + ')'
                )}</span></div>
                <div class="row"><span class="label">Device ID:</span><span class="value">${txt(
                  m.deviceId
                )}</span></div>
                <div class="row"><span class="label">OS:</span><span class="value">${esc(
                  str(m.osType) + ' ' + str(m.osVersion)
                )}</span></div>
                <div class="row"><span class="label">Model:</span><span class="value">${txt(
                  m.model
                )}</span></div>
                <div class="row"><span class="label">Registered at:</span><span class="value">${txt(
                  m.createdAt
                )}</span></div>
            </div>
            <p class="message">Please review and approve or reject this device in the admin panel.</p>
            <div class="cta-wrap">
                <a href="${attr(
                  m.appAdminUrl
                )}" class="btn-cta" target="_blank">Open E-HRMS Admin</a>
            </div>
            ${
              truthy(m.appAdminUrl)
                ? `<p class="message">Or open in browser: <a href="${attr(
                    m.appAdminUrl
                  )}" class="link-cta" target="_blank">${txt(
                    m.appAdminUrl
                  )}</a></p>`
                : ''
            }
        </div>
        <div class="footer">
            Best regards,<br/>E-HRMS System
        </div>
    </div>
</body>
</html>
`;
}

/** templates/email/leave-approval-to-user.html */
function leaveApprovalToUser(m: Model): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>E-HRMS - Leave request update</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background: #f5f5f5; }
        .container { max-width: 560px; margin: 24px auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); overflow: hidden; }
        .header-accepted { background: linear-gradient(135deg, #059669 0%, #047857 100%); color: #fff; padding: 20px 24px; }
        .header-rejected { background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); color: #fff; padding: 20px 24px; }
        .header-pending { background: linear-gradient(135deg, #d97706 0%, #b45309 100%); color: #fff; padding: 20px 24px; }
        .header h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
        .content { padding: 24px; }
        .greeting { margin-bottom: 16px; font-size: 1rem; }
        .message { margin-bottom: 20px; color: #475569; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-bottom: 16px; }
        .row { display: flex; margin-bottom: 8px; }
        .label { font-weight: 600; color: #64748b; min-width: 110px; }
        .value { color: #0f172a; }
        .footer { padding: 16px 24px; background: #f1f5f9; font-size: 0.875rem; color: #64748b; }
        .cta-wrap { margin: 20px 0; text-align: center; }
        .btn-cta { display: inline-block; padding: 12px 24px; background: #4F46E5; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .link-cta { color: #4F46E5; text-decoration: underline; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header ${
          m.status === 'ACCEPTED'
            ? 'header-accepted'
            : m.status === 'REJECTED'
            ? 'header-rejected'
            : 'header-pending'
        }">
            <h1>E-HRMS – Leave request <span>${txt(m.status)}</span></h1>
        </div>
        <div class="content">
            <p class="greeting">Dear <span>${txt(m.userFullName)}</span>,</p>
            <p class="message">Your leave request has been <strong>${txt(
              m.status
            )}</strong>.</p>
            <div class="card">
                <div class="row"><span class="label">Start date:</span><span class="value">${txt(
                  m.startDate
                )}</span></div>
                <div class="row"><span class="label">End date:</span><span class="value">${txt(
                  m.endDate
                )}</span></div>
                <div class="row"><span class="label">Type:</span><span class="value">${txt(
                  m.leaveType
                )}</span></div>
                ${
                  truthy(m.reason)
                    ? `<div class="row"><span class="label">Reason:</span><span class="value">${txt(
                        m.reason
                      )}</span></div>`
                    : ''
                }
            </div>
            <div class="cta-wrap">
                <a href="${attr(
                  m.appUrl
                )}" class="btn-cta" target="_blank">Open E-HRMS</a>
            </div>
            ${
              truthy(m.appUrl)
                ? `<p class="message">Or open in browser / mobile app: <a href="${attr(
                    m.appUrl
                  )}" class="link-cta" target="_blank">${txt(m.appUrl)}</a></p>`
                : ''
            }
            <p class="message">Best regards,<br/>Kosign HRMS</p>
        </div>
        <div class="footer">
            E-HRMS System
        </div>
    </div>
</body>
</html>
`;
}

/** templates/email/multi-device-setting-changed.html */
function multiDeviceSettingChanged(m: Model): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>E-HRMS - Multi-device setting updated</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background: #f5f5f5; }
        .container { max-width: 560px; margin: 24px auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); overflow: hidden; }
        .header { background: linear-gradient(135deg, #4F46E5 0%, #1d4ed8 100%); color: #fff; padding: 20px 24px; }
        .header h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
        .content { padding: 24px; }
        .greeting { margin-bottom: 16px; font-size: 1rem; }
        .message { margin-bottom: 20px; color: #475569; }
        .card { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 16px; margin-bottom: 16px; }
        .cta-wrap { margin: 20px 0; text-align: center; }
        .btn-cta { display: inline-block; padding: 12px 24px; background: #4F46E5; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .link-cta { color: #4F46E5; text-decoration: underline; }
        .footer { padding: 16px 24px; background: #f1f5f9; font-size: 0.875rem; color: #64748b; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>E-HRMS – Multi-device setting updated</h1>
        </div>
        <div class="content">
            <p class="greeting">Dear <span>${txt(m.userFullName)}</span>,</p>
            <p class="message">Your multi-device setting has been changed by admin to <strong>${txt(
              m.multiDevice
            )}</strong>.</p>
            <div class="card">
                ${
                  m.multiDevice === 'ON'
                    ? `<p class="message">You can now use E-HRMS on multiple devices at the same time.</p>`
                    : ''
                }
                ${
                  m.multiDevice === 'OFF'
                    ? `<p class="message">You can use E-HRMS on one device only. Other device sessions have been cleaned up.</p>`
                    : ''
                }
            </div>
            <div class="cta-wrap">
                <a href="${attr(
                  m.appUrl
                )}" class="btn-cta" target="_blank">Open E-HRMS</a>
            </div>
            ${
              truthy(m.appUrl)
                ? `<p class="message">Or open in browser / mobile app: <a href="${attr(
                    m.appUrl
                  )}" class="link-cta" target="_blank">${txt(m.appUrl)}</a></p>`
                : ''
            }
        </div>
        <div class="footer">
            Best regards,<br/>E-HRMS System
        </div>
    </div>
</body>
</html>
`;
}

/** templates/email/overtime-approval-to-user.html */
function overtimeApprovalToUser(m: Model): string {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>E-HRMS - Overtime request update</title>
    <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; background: #f5f5f5; }
        .container { max-width: 560px; margin: 24px auto; background: #fff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); overflow: hidden; }
        .header-accepted { background: linear-gradient(135deg, #059669 0%, #047857 100%); color: #fff; padding: 20px 24px; }
        .header-rejected { background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); color: #fff; padding: 20px 24px; }
        .header-pending { background: linear-gradient(135deg, #d97706 0%, #b45309 100%); color: #fff; padding: 20px 24px; }
        .header h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
        .content { padding: 24px; }
        .greeting { margin-bottom: 16px; font-size: 1rem; }
        .message { margin-bottom: 20px; color: #475569; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin-bottom: 16px; }
        .row { display: flex; margin-bottom: 8px; }
        .label { font-weight: 600; color: #64748b; min-width: 100px; }
        .value { color: #0f172a; }
        .footer { padding: 16px 24px; background: #f1f5f9; font-size: 0.875rem; color: #64748b; }
        .cta-wrap { margin: 20px 0; text-align: center; }
        .btn-cta { display: inline-block; padding: 12px 24px; background: #4F46E5; color: #fff !important; text-decoration: none; border-radius: 6px; font-weight: 600; }
        .link-cta { color: #4F46E5; text-decoration: underline; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header ${
          m.status === 'ACCEPTED'
            ? 'header-accepted'
            : m.status === 'REJECTED'
            ? 'header-rejected'
            : 'header-pending'
        }">
            <h1>E-HRMS – Overtime request <span>${txt(m.status)}</span></h1>
        </div>
        <div class="content">
            <p class="greeting">Dear <span>${txt(m.userFullName)}</span>,</p>
            <p class="message">Your overtime request has been <strong>${txt(
              m.status
            )}</strong>.</p>
            <div class="card">
                <div class="row"><span class="label">Start time:</span><span class="value">${txt(
                  m.startTime
                )}</span></div>
                <div class="row"><span class="label">End time:</span><span class="value">${txt(
                  m.endTime
                )}</span></div>
                ${
                  truthy(m.duration)
                    ? `<div class="row"><span class="label">Duration:</span><span class="value">${txt(
                        m.duration
                      )}</span></div>`
                    : ''
                }
                <div class="row"><span class="label">Type:</span><span class="value">${txt(
                  m.overTimeType
                )}</span></div>
                ${
                  truthy(m.reason)
                    ? `<div class="row"><span class="label">Reason:</span><span class="value">${txt(
                        m.reason
                      )}</span></div>`
                    : ''
                }
            </div>
            <div class="cta-wrap">
                <a href="${attr(
                  m.appUrl
                )}" class="btn-cta" target="_blank">Open E-HRMS</a>
            </div>
            ${
              truthy(m.appUrl)
                ? `<p class="message">Or open in browser / mobile app: <a href="${attr(
                    m.appUrl
                  )}" class="link-cta" target="_blank">${txt(m.appUrl)}</a></p>`
                : ''
            }
            <p class="message">Best regards,<br/>Kosign HRMS</p>
        </div>
        <div class="footer">
            E-HRMS System
        </div>
    </div>
</body>
</html>
`;
}

const TEMPLATES: Record<string, (m: Model) => string> = {
  'email/device-approved-to-user': deviceApprovedToUser,
  'email/device-request-to-hr': deviceRequestToHr,
  'email/leave-approval-to-user': leaveApprovalToUser,
  'email/multi-device-setting-changed': multiDeviceSettingChanged,
  'email/overtime-approval-to-user': overtimeApprovalToUser
};

export const EMAIL_TEMPLATE_NAMES = Object.keys(TEMPLATES);

/**
 * Renders a template by its Spring name ("email/leave-approval-to-user"; the "email/" prefix is optional).
 * Model keys are the Thymeleaf variable names (userFullName, status, startDate, appUrl, ...).
 */
export function renderEmailTemplate(name: string, model: Model): string {
  const key = name.startsWith('email/') ? name : 'email/' + name;
  const fn = TEMPLATES[key];
  if (!fn) throw new Error('Unknown email template: ' + name);
  return fn(model);
}
