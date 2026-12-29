import 'server-only';
import type { NextRequest } from 'next/server';
import { sql } from '../db';
import { env } from '../env';
import type { Principal } from '../auth';
import { ApiError, badRequest, notFound, ok, payloadTooLarge } from '../http';
import {
  companyPrefixOf,
  deleteFile,
  load,
  loadAsResourceFromImage,
  loadAsResourceFromTemporary,
  megabytes,
  store,
  validate,
  type StoredFile
} from './file-system-storage-service';
import { loadCurrentUser } from './user-service';

/**
 * Port of common/storage/FileUploadController (/api/files/**). The route files under app/api/files
 * only call these. GET is public (SecurityConfiguration permits GET /files/**); upload/delete need a session.
 */

const DEFAULT_CONTENT_TYPE = 'application/octet-stream';
export const SANDBOX_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; sandbox";
const MAX_FILES_PER_UPLOAD = 20;

const lower = (s: string) => s.toLowerCase();
const isSvg = (f: string) => lower(f).endsWith('.svg');

function isImageExtension(f: string): boolean {
  const l = lower(f);
  return [
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.bmp',
    '.webp',
    '.svg',
    '.ico',
    '.heic',
    '.heif'
  ].some((e) => l.endsWith(e));
}

/** SVG and anything that is neither a raster image nor a PDF get a sandbox CSP. */
export function needsSandbox(f: string): boolean {
  if (isSvg(f)) return true;
  return !isImageExtension(f) && !lower(f).endsWith('.pdf');
}

function contentTypeOf(f: string): string {
  const l = lower(f);
  if (l.endsWith('.png')) return 'image/png';
  if (l.endsWith('.jpg') || l.endsWith('.jpeg')) return 'image/jpeg';
  if (l.endsWith('.gif')) return 'image/gif';
  if (l.endsWith('.bmp')) return 'image/bmp';
  if (l.endsWith('.webp')) return 'image/webp';
  if (l.endsWith('.svg')) return 'image/svg+xml';
  if (l.endsWith('.ico')) return 'image/x-icon';
  if (l.endsWith('.heic')) return 'image/heic';
  if (l.endsWith('.heif')) return 'image/heif';
  if (l.endsWith('.pdf')) return 'application/pdf';
  return DEFAULT_CONTENT_TYPE;
}

/** The path segment as the stored name (decoded once when the router left %-escapes in it). */
export function filenameParam(raw: string | string[] | undefined): string {
  let f = Array.isArray(raw) ? raw.join('/') : raw ?? '';
  if (f.includes('%')) {
    try {
      f = decodeURIComponent(f);
    } catch {
      /* keep as is */
    }
  }
  return f;
}

/** 400 for an empty name or one with "..", "/" or "\" (IllegalArgumentException messages). */
export function validateFilename(filename: string | null | undefined): void {
  if (filename == null || filename.trim() === '')
    throw badRequest('Filename must not be empty');
  if (
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\')
  ) {
    throw badRequest('Invalid filename: path traversal not allowed');
  }
}

async function loadResource(
  filename: string,
  isImage: boolean
): Promise<StoredFile> {
  try {
    return isImage
      ? await loadAsResourceFromImage(filename)
      : await loadAsResourceFromTemporary(filename);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    try {
      return isImage
        ? await loadAsResourceFromTemporary(filename)
        : await loadAsResourceFromImage(filename);
    } catch (e2) {
      if (e2 instanceof ApiError && e2.status === 404)
        throw notFound('File not found: ' + filename);
      throw e2;
    }
  }
}

/** GET /api/files/{filename}: raster images inline, everything else as a download. */
export async function serveFile(filename: string): Promise<Response> {
  validateFilename(filename);
  const isImage = isImageExtension(filename);
  const file = await loadResource(filename, isImage);
  const inline = isImage && !isSvg(filename);
  const safe = file.filename.replace(/"/g, "'").replace(/\\/g, '_');
  // Header values must be ByteStrings; non-Latin-1 characters are replaced (stored names are ASCII).
  const disposition = `${
    inline ? 'inline' : 'attachment'
  }; filename="${safe.replace(/[^\x20-\x7e]/g, '_')}"`;
  const headers: Record<string, string> = {
    'Content-Type': contentTypeOf(filename),
    'Content-Disposition': disposition,
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': String(file.blob.size)
  };
  if (needsSandbox(filename)) headers['Content-Security-Policy'] = SANDBOX_CSP;
  return new Response(file.blob, { status: 200, headers });
}

/** POST /api/files/upload: part "file" (one) and/or repeated "files" parts. */
export async function handleFileUpload(
  req: NextRequest,
  user: Principal
): Promise<Response> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('multipart/form-data')) {
    throw new ApiError(415, 'This type of content is not supported.');
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  const single = form.get('file');
  const files = form.getAll('files');
  const many = files.length > 0;
  const all: unknown[] = [];
  if (single != null) all.push(single);
  all.push(...files);
  if (all.length === 0) throw badRequest('File is empty or not provided');
  if (all.length > MAX_FILES_PER_UPLOAD)
    throw badRequest(`Upload at most ${MAX_FILES_PER_UPLOAD} files at a time`);
  let total = 0;
  for (const f of all) {
    if (!(f instanceof File) || f.size === 0)
      throw badRequest('File is empty or not provided');
    total += f.size;
  }
  const maxRequest = env.uploadMaxRequestBytes;
  if (total > maxRequest)
    throw payloadTooLarge(
      `Upload is too large. The limit is ${megabytes(maxRequest)} per upload.`
    );
  for (const f of all as File[]) validate(f);

  let username = 'user';
  try {
    const me = await loadCurrentUser(user);
    username =
      [me.name, me.loginId, me.fullName].find(
        (s) => s != null && s.trim() !== ''
      ) ?? 'user';
  } catch {
    /* no employee row: default name */
  }
  const stored: { filename: string }[] = [];
  for (const f of all as File[])
    stored.push({ filename: await store(f, username, user.orgId) });
  return ok(
    many ? stored : stored[0],
    many
      ? `${stored.length} files uploaded successfully`
      : 'File uploaded successfully'
  );
}

/**
 * New uploads are "<companyId>_..."; files without any company prefix (uploaded before companies were
 * separated) belong to STORAGE_LEGACY_FILES_COMPANY when it is set, else to nobody.
 */
async function belongsToCompany(
  filename: string,
  companyId: string
): Promise<boolean> {
  if (filename.startsWith(companyPrefixOf(companyId))) return true;
  const legacy = env.legacyFilesCompany;
  if (!legacy || legacy !== companyId) return false;
  const prefixes = (
    await sql`select id from organization where id is not null and id <> ''`
  ).map((r) => companyPrefixOf(r.id as string));
  return !prefixes.some((p) => filename.startsWith(p));
}

/** DELETE /api/files/{filename}: only files of the signed-in user's company (404 otherwise). */
export async function deleteFileOfCompany(
  filename: string,
  user: Principal
): Promise<Response> {
  validateFilename(filename);
  if (!(await belongsToCompany(filename, user.orgId)))
    throw notFound('File not found: ' + filename);
  if (!(await load(filename)))
    throw notFound('Could not read file: ' + filename);
  await deleteFile(filename);
  return ok(null, 'File deleted successfully');
}
