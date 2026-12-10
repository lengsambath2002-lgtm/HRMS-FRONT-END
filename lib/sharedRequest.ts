/**
 * Runs `fn` once per key and shares the result with every caller for `ttlMs`.
 * The sidebar is mounted twice (desktop + mobile drawer) and re-renders as roles load,
 * so without this each badge request went out 2–3 times per page.
 */
const cache = new Map<string, { at: number; promise: Promise<any> }>();

export function sharedRequest<T>(
  key: string,
  fn: () => Promise<T>,
  ttlMs = 15_000
): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise;
  const promise = fn().catch((e) => {
    cache.delete(key); // do not keep failures
    throw e;
  });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

/** Forget cached results (after an approval, so badges refresh immediately). */
export function invalidateShared(prefix = '') {
  for (const k of Array.from(cache.keys()))
    if (k.startsWith(prefix)) cache.delete(k);
}
