import 'server-only';
import bcrypt from 'bcryptjs';

/**
 * Spring's BCryptPasswordEncoder (strength 10). Hashes are written with the $2a$ prefix Spring writes
 * (bcryptjs defaults to $2b$; the algorithm is the same), and existing $2a$/$2b$/$2y$ hashes verify.
 */
export async function encode(raw: string): Promise<string> {
  const salt = (await bcrypt.genSalt(10)).replace(/^\$2b\$/, '$2a$');
  return bcrypt.hash(raw, salt);
}

export async function matches(
  raw: string | null | undefined,
  hash: string | null | undefined
): Promise<boolean> {
  if (raw == null || !hash) return false;
  try {
    return await bcrypt.compare(raw, hash);
  } catch {
    return false;
  }
}
