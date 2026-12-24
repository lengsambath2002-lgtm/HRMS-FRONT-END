/**
 * Shrinks a photo in the browser before it is uploaded, so a profile photo shown at avatar size is
 * not a multi-megabyte original (every page loads it in the header).
 *
 * The longest side becomes at most `max` px and the result is WebP (JPEG where the browser cannot
 * write WebP). The original is kept when it cannot be decoded (e.g. HEIC on some browsers), is an
 * animation or vector (GIF, SVG), or the shrunk file would not be smaller.
 */
export async function shrinkImage(file: File, max = 512): Promise<File> {
  if (!file.type.startsWith('image/') || /gif|svg/.test(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file; // a format this browser cannot decode: let the server take it as it is
  }
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const toBlob = (type: string) =>
    new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.85));
  let blob = await toBlob('image/webp');
  let ext = 'webp';
  if (!blob || blob.type !== 'image/webp') {
    blob = await toBlob('image/jpeg');
    ext = 'jpg';
  }
  if (!blob || blob.size >= file.size) return file;
  const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}
