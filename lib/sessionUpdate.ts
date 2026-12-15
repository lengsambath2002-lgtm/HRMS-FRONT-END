// The signed-in session is kept in the browser ("access", in localStorage or sessionStorage). Screens that
// change what it shows, such as the profile photo, patch it here so the header updates without signing in again.

export const SESSION_UPDATED = 'hrms:session-updated';

/** Merges `patch` into the stored session (wherever it is kept) and tells open screens to re-read it. */
export function patchStoredSession(patch: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  [localStorage, sessionStorage].forEach((store) => {
    const raw = store.getItem('access');
    if (!raw) return;
    try {
      store.setItem('access', JSON.stringify({ ...JSON.parse(raw), ...patch }));
    } catch {
      /* not our JSON: leave it */
    }
  });
  window.dispatchEvent(new Event(SESSION_UPDATED));
}
