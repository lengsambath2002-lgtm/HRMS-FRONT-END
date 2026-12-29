import 'server-only';
import type { RequestKind, RequestRow } from '../kinds';

/**
 * CUSTOM: a form HR made of free fields (allowance, sport, trip, …). Port of FormRequestService for those
 * forms. It has no system fields: every field is HR's, so the engine checks all of them with
 * `cleanValues` (lib/server/requests/fields.ts, the port of FormFields) and nothing is stored in the typed
 * columns. Approved: no effect (FormRequestService.applyEffect did nothing for CUSTOM).
 */

const MAX_SUMMARY = 120;

function short(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (o.from != null || o.to != null)
      return `${o.from ?? ''} – ${o.to ?? ''}`;
    return null;
  }
  const s = String(v).replace(/\s+/g, ' ').trim();
  if (/^(https?:\/\/|\/)/.test(s)) return null; // file links say nothing in a summary
  return s;
}

export const customKind: RequestKind = {
  kind: 'CUSTOM',
  defaults: { name: 'Request', icon: 'file-text', workflowType: 'HR_REQUEST' },
  async systemFields() {
    return [];
  },
  async validate() {
    return {};
  },
  summary(req: RequestRow) {
    const parts = Object.values(req.values ?? {})
      .map(short)
      .filter((s): s is string => !!s)
      .slice(0, 3);
    const s = parts.length
      ? `${req.formName} · ${parts.join(' · ')}`
      : req.formName;
    return s.length <= MAX_SUMMARY ? s : s.substring(0, MAX_SUMMARY - 1) + '…';
  }
};
