import { API_URL } from '@/lib/api/ihttp';
import { MOCK_MODE, mockFetch } from '@/lib/mock';
import { mockFileSrc } from '@/lib/mock/files-data';

/**
 * Upload a file to POST /files/upload (multipart/form-data, field "file").
 * Server returns filename; client can build URL as API_URL + '/files/' + filename.
 */
export async function uploadFile(file: File): Promise<{ filename: string }> {
  const token =
    typeof localStorage !== 'undefined' ? localStorage.getItem('tid') : null;
  if (!token) {
    throw new Error('Missing access token');
  }

  const formData = new FormData();
  formData.append('file', file);

  const base = (API_URL || '').replace(/\/$/, '');
  const uploadUrl = `${base}/files/upload`;
  // demo mode: the file is kept in the browser (lib/mock/files-data.ts)
  const response = await (MOCK_MODE ? mockFetch : fetch)(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: formData
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      message: `Upload failed with status ${response.status}`
    }));
    throw new Error(
      errorData.message || `Upload failed with status ${response.status}`
    );
  }

  const data = await response.json();
  const filename =
    data?.filename ?? data?.payload?.filename ?? data?.data?.filename;
  if (typeof filename !== 'string' || !filename) {
    throw new Error('Upload response did not return a filename');
  }
  return { filename };
}

/** The server stores at most this many files per POST /files/upload. */
const MAX_FILES_PER_UPLOAD = 20;

/**
 * Upload several files with one POST /files/upload per 20 files (repeated multipart parts named
 * "files"). Returns the stored filenames in the same order. Nothing is stored for a batch that has
 * an empty file: the server checks every file first.
 */
export async function uploadFiles(
  files: File[]
): Promise<{ filename: string }[]> {
  if (!files.length) return [];
  const token =
    typeof localStorage !== 'undefined' ? localStorage.getItem('tid') : null;
  if (!token) {
    throw new Error('Missing access token');
  }
  const base = (API_URL || '').replace(/\/$/, '');
  const uploadUrl = `${base}/files/upload`;
  const out: { filename: string }[] = [];
  for (let i = 0; i < files.length; i += MAX_FILES_PER_UPLOAD) {
    const formData = new FormData();
    files
      .slice(i, i + MAX_FILES_PER_UPLOAD)
      .forEach((f) => formData.append('files', f));
    const response = await (MOCK_MODE ? mockFetch : fetch)(uploadUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });
    const data = await response.json().catch(() => ({
      message: `Upload failed with status ${response.status}`
    }));
    if (!response.ok) {
      throw new Error(
        data?.message || `Upload failed with status ${response.status}`
      );
    }
    const list: any[] = Array.isArray(data?.payload)
      ? data.payload
      : data?.payload?.filename
      ? [data.payload]
      : [];
    for (const item of list) {
      if (typeof item?.filename !== 'string' || !item.filename)
        throw new Error('Upload response did not return a filename');
      out.push({ filename: item.filename });
    }
  }
  if (out.length !== files.length)
    throw new Error('Upload response did not return every filename');
  return out;
}

/** Build full URL for a file returned by upload (base URL + /files/{filename}). */
export function buildFileUrl(filename: string): string {
  if (/^(https?|data|blob):/.test(filename)) return filename;
  // demo mode: uploads live in the browser, so hand out their data: URL
  if (MOCK_MODE) return mockFileSrc(filename) ?? filename;
  const base = (API_URL || '').replace(/\/$/, '');
  return `${base}/files/${filename.replace(/^\//, '')}`;
}

/** Delete one of my company's files (DELETE /files/{filename}). Errors are ignored by callers that clean up. */
export async function deleteFile(filename: string): Promise<void> {
  if (MOCK_MODE) return;
  const token =
    typeof localStorage !== 'undefined' ? localStorage.getItem('tid') : null;
  if (!token) return;
  const base = (API_URL || '').replace(/\/$/, '');
  await fetch(`${base}/files/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
}
