import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { badRequest, conflict, notFound } from '../http';
import { requirePermission } from '../core/role-service';

/**
 * Port of platform/service/CompanyInfoService: Settings > Company — the company's own information that HR
 * keeps up to date, and its plan (read-only). Always the signed-in user's own company.
 */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s]{6,40}$/;
const TAX_ID = /^[A-Za-z0-9][A-Za-z0-9\-/ ]{2,39}$/;
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_CHARS = 400_000;

async function myCompany(p: Principal) {
  const me = await requirePermission(p, 'settings.manage');
  const [o] =
    await sql`select * from organization where id = ${me.organizationId}`;
  if (!o) throw notFound('Company not found.');
  return o;
}

async function view(o: Record<string, any>) {
  const [{ n }] = await sql`
    select count(*)::int as n from users where organization_id = ${o.id} and (active_status is null or active_status <> 'N')`;
  return {
    id: o.id,
    code: o.code,
    name: o.name,
    taxId: o.taxId,
    phone: o.contactPhone,
    email: o.contactEmail,
    address: o.address,
    hrContactName: o.hrContactName,
    hrContactTitle: o.hrContactTitle,
    hrContactPhone: o.hrContactPhone,
    hrContactEmail: o.hrContactEmail,
    seal: o.seal,
    plan: o.plan,
    employeeLimit: o.employeeLimit,
    trialEndsAt: o.trialEndsAt,
    activeEmployeeCount: n,
    createdAt: o.createdAt
  };
}

export async function get(p: Principal) {
  return view(await myCompany(p));
}

function text(body: Record<string, unknown>, key: string): string | null {
  const v = body[key];
  if (v == null) return null;
  const s = (typeof v === 'string' ? v : String(v)).trim();
  return s === '' ? null : s;
}

function max(v: string | null, len: number, what: string) {
  if (v != null && v.length > len)
    throw badRequest(
      'The ' + what + ' is too long (' + len + ' characters at most).'
    );
  return v;
}

function phone(v: string | null, what: string) {
  if (v != null && !PHONE.test(v))
    throw badRequest('The ' + what + ' is not a valid phone number.');
  return v;
}

function email(v: string | null, what: string) {
  if (v == null) return null;
  if (v.length > 150 || !EMAIL.test(v))
    throw badRequest('The ' + what + ' is not a valid email address.');
  return v.toLowerCase();
}

export async function update(p: Principal, body: Record<string, unknown>) {
  const o = await myCompany(p);
  const has = (k: string) => k in body;
  if (has('name')) {
    const name = text(body, 'name');
    if (name == null) throw badRequest('Enter the company name.');
    if (name.length > 200)
      throw badRequest(
        'The company name is too long (200 characters at most).'
      );
    o.name = name;
  }
  if (has('taxId')) {
    const tax = text(body, 'taxId');
    if (tax != null && !TAX_ID.test(tax))
      throw badRequest(
        'The tax ID can use letters, numbers, - and / (3 to 40 characters).'
      );
    if (tax != null) {
      const [taken] =
        await sql`select 1 from organization where upper(tax_id) = upper(${tax}) and id <> ${o.id} limit 1`;
      if (taken) throw conflict('Another company already uses this tax ID.');
    }
    o.taxId = tax == null ? null : tax.toUpperCase();
  }
  if (has('phone'))
    o.contactPhone = phone(text(body, 'phone'), 'company phone');
  if (has('email'))
    o.contactEmail = email(text(body, 'email'), 'company email');
  if (has('address')) o.address = max(text(body, 'address'), 500, 'address');
  if (has('hrContactName'))
    o.hrContactName = max(text(body, 'hrContactName'), 150, 'HR contact name');
  if (has('hrContactTitle'))
    o.hrContactTitle = max(
      text(body, 'hrContactTitle'),
      150,
      'HR contact title'
    );
  if (has('hrContactPhone'))
    o.hrContactPhone = phone(text(body, 'hrContactPhone'), 'HR contact phone');
  if (has('hrContactEmail'))
    o.hrContactEmail = email(text(body, 'hrContactEmail'), 'HR contact email');
  if (has('seal')) {
    const seal = text(body, 'seal');
    if (seal != null) {
      if (seal.length > MAX_IMAGE_CHARS)
        throw badRequest('The seal is too big. Use an image under 300 KB.');
      if (!IMAGE.test(seal))
        throw badRequest('The seal must be a PNG, JPEG or WebP image.');
    }
    o.seal = seal;
  }
  await sql`
    update organization set name = ${o.name}, tax_id = ${o.taxId}, contact_phone = ${o.contactPhone},
           contact_email = ${o.contactEmail}, address = ${o.address}, hr_contact_name = ${o.hrContactName},
           hr_contact_title = ${o.hrContactTitle}, hr_contact_phone = ${o.hrContactPhone},
           hr_contact_email = ${o.hrContactEmail}, seal = ${o.seal}
    where id = ${o.id}`;
  return view(o);
}
