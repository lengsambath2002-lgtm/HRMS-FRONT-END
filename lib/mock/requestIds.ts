/**
 * Demo ids of the one Request / Approve API: HR-form requests keep their own id, leave and overtime
 * requests (stored in their own demo tables, which balances read) are shown as LEAVE_BASE + id and
 * OT_BASE + id, so every request and its notifications share one id space as on the server.
 */
export const LEAVE_BASE = 100000;
export const OT_BASE = 200000;
