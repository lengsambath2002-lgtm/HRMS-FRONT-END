import { API_URL } from './ihttp';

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
  const response = await fetch(uploadUrl, {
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

/** Build full URL for a file returned by upload (base URL + /files/{filename}). */
export function buildFileUrl(filename: string): string {
  if (filename.startsWith('http')) return filename;
  const base = (API_URL || '').replace(/\/$/, '');
  return `${base}/files/${filename.replace(/^\//, '')}`;
}
