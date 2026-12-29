import 'server-only';
import { randomBytes } from 'crypto';
import { ApiError, badRequest, notFound, payloadTooLarge } from '../http';
import {
  MAX_FILE_BYTES,
  fileExists,
  getFileOrNull,
  putFile,
  removeFile
} from '../storage';

/**
 * Port of common/storage/FileSystemStorageService on Supabase Storage (lib/server/storage.ts).
 * Object keys keep the Spring layout under app.storage.root:
 *   images  -> "storage/image/<name>"       (jpg jpeg png gif bmp webp svg ico)
 *   others  -> "storage/temporary/<name>"
 * Stored names are "<companyId>_<24 hex>_<sanitized original name>".
 */

/** File types an upload may have (lower-case extension). */
export const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'svg',
  'bmp',
  'heic',
  'heif',
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt'
]);
export const IMAGE_PREFIX = 'storage/image/';
export const TEMPORARY_PREFIX = 'storage/temporary/';
export { MAX_FILE_BYTES };

/** UploadRejectedException.megabytes */
export function megabytes(bytes: number): string {
  const mb = Math.floor(bytes / (1024 * 1024));
  return mb > 0 && bytes % (1024 * 1024) === 0 ? `${mb} MB` : `${bytes} bytes`;
}

/** Guava Files.getFileExtension: text after the last "." of the last path segment, or "". */
export function getFileExtension(name: string): string {
  const base = name.substring(
    Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1
  );
  const i = base.lastIndexOf('.');
  return i === -1 ? '' : base.substring(i + 1);
}

/** Extensions stored under storage/image (FileSystemStorageService.isImageFile). */
export function isImageFile(ext: string | null | undefined): boolean {
  return (
    !!ext &&
    ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(
      ext.toLowerCase()
    )
  );
}

/** The original file name without folders; 400 when missing or containing "..". */
export function baseName(file: File): string {
  const original = file.name;
  if (original == null || original.trim() === '')
    throw badRequest('The file has no name.');
  if (original.includes('..'))
    throw badRequest('Invalid filename: path traversal not allowed.');
  if (original.includes('\0')) throw badRequest('Invalid filename.');
  const parts = original.replace(/\\/g, '/').split('/');
  const name = (parts[parts.length - 1] ?? '').trim();
  if (name === '') throw badRequest('The file has no name.');
  return name;
}

/**
 * Rejects (nothing stored) unless the file is non-empty, named without "..", of an allowed type and
 * within MAX_FILE_BYTES: 400 or 413 with the Java messages.
 */
export function validate(file: File | null | undefined): void {
  if (!file || file.size === 0)
    throw badRequest('File is empty or not provided');
  if (file.size > MAX_FILE_BYTES) {
    throw payloadTooLarge(
      `File is too large. The limit is ${megabytes(MAX_FILE_BYTES)} per file.`
    );
  }
  const ext = getFileExtension(baseName(file)).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw badRequest(
      `This file type is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS]
        .sort()
        .join(', ')}.`
    );
  }
}

/** Company prefix of stored names: "<orgId with unsafe characters as _>_". */
export function companyPrefixOf(companyId: string): string {
  return companyId.replace(/[^A-Za-z0-9_\-]/g, '_') + '_';
}

/**
 * Stores the file and returns its stored name. Same rules as Java, plus one difference: Supabase
 * Storage keys accept ASCII only, so letters outside ASCII (Khmer, Korean...) become "_" too.
 * `username` is kept for signature parity (Java ignored it as well).
 */
export async function store(
  file: File,
  _username: string,
  companyPrefix?: string | null
): Promise<string> {
  validate(file);
  let safe = baseName(file)
    .replace(/[^\p{L}\p{N}._ \-]/gu, '_')
    .replace(/[^A-Za-z0-9._ \-]/g, '_')
    .replace(/_+/g, '_');
  if (safe.trim() === '')
    throw new ApiError(500, 'Failed to store file with invalid filename.');
  safe = randomBytes(12).toString('hex') + '_' + safe;
  if (companyPrefix != null && companyPrefix.trim() !== '')
    safe = companyPrefixOf(companyPrefix) + safe;
  const ext = getFileExtension(safe);
  const key = (isImageFile(ext) ? IMAGE_PREFIX : TEMPORARY_PREFIX) + safe;
  await putFile(key, await file.arrayBuffer(), file.type || undefined);
  return safe;
}

export interface StoredFile {
  filename: string;
  key: string;
  blob: Blob;
}

/** 404 "Image not found: <name>" unless storage/image/<name> exists. */
export async function loadAsResourceFromImage(
  filename: string
): Promise<StoredFile> {
  const key = IMAGE_PREFIX + filename;
  const blob = await getFileOrNull(key);
  if (!blob) throw notFound('Image not found: ' + filename);
  return { filename, key, blob };
}

/** 404 "File not found: <name>" unless storage/temporary/<name> exists. */
export async function loadAsResourceFromTemporary(
  filename: string
): Promise<StoredFile> {
  const key = TEMPORARY_PREFIX + filename;
  const blob = await getFileOrNull(key);
  if (!blob) throw notFound('File not found: ' + filename);
  return { filename, key, blob };
}

/** Key of a stored file: storage/temporary first, then storage/image; null when in neither. */
export async function load(filename: string): Promise<string | null> {
  if (await fileExists(TEMPORARY_PREFIX + filename))
    return TEMPORARY_PREFIX + filename;
  if (await fileExists(IMAGE_PREFIX + filename)) return IMAGE_PREFIX + filename;
  return null;
}

/** Either folder (temporary first); 404 "Could not read file: <name>". */
export async function loadAsResource(filename: string): Promise<StoredFile> {
  const key = await load(filename);
  const blob = key ? await getFileOrNull(key) : null;
  if (!key || !blob) throw notFound('Could not read file: ' + filename);
  return { filename, key, blob };
}

/**
 * A file by URL, path or name (no HTTP call): ".../storage/image/x.png", "storage/temporary/x.pdf"
 * or "x.png" (then both folders are searched).
 */
export async function getByUrl(
  urlOrPath: string | null | undefined
): Promise<StoredFile> {
  if (urlOrPath == null || urlOrPath.trim() === '')
    throw notFound('URL or path is empty');
  const normalized = urlOrPath.replace(/\\/g, '/').trim();
  const filename = normalized.includes('/')
    ? normalized.substring(normalized.lastIndexOf('/') + 1)
    : normalized;
  if (filename.trim() === '')
    throw notFound('Could not extract filename from: ' + urlOrPath);
  if (normalized.includes('/storage/image/') || normalized.includes('/image/'))
    return loadAsResourceFromImage(filename);
  if (
    normalized.includes('/storage/temporary/') ||
    normalized.includes('/temporary/')
  )
    return loadAsResourceFromTemporary(filename);
  return loadAsResource(filename);
}

/** Deletes a stored file from whichever folder has it; 404 "File not found: <name>". */
export async function deleteFile(filename: string): Promise<void> {
  const key = await load(filename);
  if (!key) throw notFound('File not found: ' + filename);
  await removeFile(key);
}
