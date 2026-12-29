import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';
import { ApiError } from './http';

/**
 * Uploaded files in Supabase Storage (was FileSystemStorageService under app.storage.root).
 * The bucket is private; files are served through /api/files/** so URLs stay the same.
 * Object keys keep the old relative paths, so the file migration is a straight copy.
 */
let client: SupabaseClient | null = null;
function storage() {
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return client.storage.from(env.storageBucket);
}

export const MAX_FILE_BYTES = Number(
  process.env.UPLOAD_MAX_FILE_BYTES || 10 * 1024 * 1024
);

/** Rejects paths that could escape the old storage layout ("..", absolute, backslashes). */
export function safeKey(key: string): string {
  const k = key.replace(/^\/+/, '');
  if (!k || k.includes('..') || k.includes('\\') || k.includes('\0')) {
    throw new ApiError(400, 'The file name is not valid.');
  }
  return k;
}

export async function putFile(
  key: string,
  body: ArrayBuffer | Blob,
  contentType?: string
) {
  const { error } = await storage().upload(safeKey(key), body, {
    contentType,
    upsert: false
  });
  if (error) throw new ApiError(500, 'The file could not be saved.');
}

export async function getFile(key: string): Promise<Blob> {
  const { data, error } = await storage().download(safeKey(key));
  if (error || !data) throw new ApiError(404, 'File not found.');
  return data;
}

export async function removeFile(key: string) {
  await storage().remove([safeKey(key)]);
}

/** Whether an object exists (no download). */
export async function fileExists(key: string): Promise<boolean> {
  const { data, error } = await storage().exists(safeKey(key));
  return !error && !!data;
}

/** The stored object, or null when it does not exist (getFile throws 404 instead). */
export async function getFileOrNull(key: string): Promise<Blob | null> {
  const { data, error } = await storage().download(safeKey(key));
  return error || !data ? null : data;
}
