import { invalidateBadgeCounts } from '@/lib/api/badges';

/**
 * Fired after a request is approved, rejected, cancelled or deleted, so approval counts reload
 * (the sidebar, the phone tab bar and the Approve page listen).
 */
export const APPROVAL_EVENT = 'cohr:approval-counts';

// Global function to refresh UMS pending count
let umsRefreshCallback: (() => void) | null = null;

export const setUmsPendingRefreshCallback = (callback: () => void) => {
  umsRefreshCallback = callback;
};

export const refreshUmsPendingCount = () => {
  if (umsRefreshCallback) {
    umsRefreshCallback();
  }
};

/**
 * Ask every badge (sidebar, phone tab bar, Approvals tabs) for fresh request counts. Call it after
 * any approve / reject / cancel / delete, single or bulk. The cache is dropped first (forced), then
 * the badges are told; a second round a moment later catches a count read that was already on its
 * way while the decision was being saved, which would otherwise keep the old number (e.g. "1"
 * after the last request was approved) until the page is reloaded.
 */
export const refreshApprovalCounts = () => {
  if (typeof window === 'undefined') return;
  const fire = () => {
    invalidateBadgeCounts(true);
    window.dispatchEvent(
      new CustomEvent(APPROVAL_EVENT, { detail: 'requests' })
    );
  };
  fire();
  window.setTimeout(fire, 1200);
};
