import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { id as currentCompanyId } from '../core/current-company';
import { requirePermission } from '../core/role-service';
import { ownHourSet } from '../core/company-settings';
import { splitDomains } from '../account/local-auth-service';

/** Port of platform/service/BrandingService and the PUT logic of BrandingController. */

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const DOMAIN =
  /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
/** About 300 KB of image. */
const MAX_LOGO_CHARS = 400_000;

interface BrandingRow {
  id: string;
  name: string | null;
  code: string | null;
  logo: string | null;
  icon: string | null;
  brandColor: string | null;
  defaultHourSetId: number | null;
  googleDomains: string | null;
}

export async function company(orgId: string): Promise<BrandingRow> {
  const [o] = await sql<BrandingRow[]>`
    select id, name, code, logo, icon, brand_color, default_hour_set_id, google_domains from organization where id = ${orgId}`;
  if (!o) throw notFound('Company not found.');
  return o;
}

export function view(o: BrandingRow) {
  return {
    id: o.id,
    name: o.name,
    code: o.code,
    logo: o.logo,
    icon: o.icon,
    brandColor: o.brandColor,
    defaultHourSetId: o.defaultHourSetId,
    googleDomains: splitDomains(o.googleDomains)
  };
}

/** Name, code, logo, icon, colour and sign-in settings of the signed-in user's company. */
export async function current(p: Principal) {
  return view(await company(currentCompanyId(p)));
}

const asText = (v: unknown) =>
  (v == null ? '' : typeof v === 'string' ? v : String(v)).trim();

function image(v: unknown, what: 'logo' | 'icon'): string | null {
  const s = asText(v);
  if (s === '') return null;
  if (s.length > MAX_LOGO_CHARS)
    throw badRequest(`The ${what} is too big. Use an image under 300 KB.`);
  if (!LOGO.test(s))
    throw badRequest(`The ${what} must be a PNG, JPEG or WebP image.`);
  return s;
}

/** PUT /v1/company/branding (needs settings.manage). */
export async function update(p: Principal, body: Record<string, unknown>) {
  const me = await requirePermission(p, 'settings.manage');
  const orgId = me.organizationId!;
  const o = await company(orgId);
  if ('logo' in body) o.logo = image(body.logo, 'logo');
  if ('icon' in body) o.icon = image(body.icon, 'icon');
  if ('brandColor' in body) {
    const c = asText(body.brandColor);
    if (c === '') o.brandColor = null;
    else {
      if (!COLOR.test(c)) throw badRequest('Colour must look like #596AF4.');
      o.brandColor = c.toUpperCase();
    }
  }
  if ('googleDomains' in body) {
    const raw = body.googleDomains;
    const joined = Array.isArray(raw)
      ? raw.map((x) => String(x)).join(',')
      : raw == null
      ? ''
      : String(raw);
    const domains = splitDomains(joined);
    for (const d of domains) {
      if (!DOMAIN.test(d))
        throw badRequest(
          '"' + d + '" is not a valid email domain (e.g. acme.com).'
        );
    }
    if (domains.join(',').length > 500) throw badRequest('Too many domains.');
    o.googleDomains = domains.length === 0 ? null : domains.join(',');
  }
  if ('defaultHourSetId' in body) {
    const raw = body.defaultHourSetId;
    if (raw == null || String(raw).trim() === '') o.defaultHourSetId = null;
    else {
      const t = String(raw).trim();
      if (!/^[+-]?\d+$/.test(t)) throw badRequest('Choose a work schedule.');
      const id = Number(t);
      if ((await ownHourSet(orgId, id)) == null)
        throw badRequest("That work schedule is not one of your company's.");
      o.defaultHourSetId = id;
    }
  }
  await sql`
    update organization set logo = ${o.logo}, icon = ${o.icon}, brand_color = ${o.brandColor},
           google_domains = ${o.googleDomains}, default_hour_set_id = ${o.defaultHourSetId}
    where id = ${orgId}`;
  return view(o);
}
