/** Fired after a leave or overtime request is handled, so approval counts reload. */
export const APPROVAL_EVENT = 'cohr:approval-counts';

// Global function to refresh device pending count
let refreshCallback: (() => void) | null = null;

export const setDevicePendingRefreshCallback = (callback: () => void) => {
  refreshCallback = callback;
};

export const refreshDevicePendingCount = () => {
  if (refreshCallback) {
    refreshCallback();
  }
};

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

// Global function to refresh leave pending count
let leaveRefreshCallback:
  | ((dateRange?: { start: any; end: any }) => void)
  | null = null;

export const setLeavePendingRefreshCallback = (
  callback: (dateRange?: { start: any; end: any }) => void
) => {
  leaveRefreshCallback = callback;
};

export const refreshLeavePendingCount = (dateRange?: {
  start: any;
  end: any;
}) => {
  if (leaveRefreshCallback) {
    leaveRefreshCallback(dateRange);
  }
  // the phone tab bar and Approval page listen too (features/requests/hooks/useApprovalCounts.ts)
  if (typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent(APPROVAL_EVENT, { detail: 'leave' }));
};

// Global function to refresh overtime pending count
let overtimeRefreshCallback:
  | ((dateRange?: { start: any; end: any }) => void)
  | null = null;

export const setOvertimePendingRefreshCallback = (
  callback: (dateRange?: { start: any; end: any }) => void
) => {
  overtimeRefreshCallback = callback;
};

export const refreshOvertimePendingCount = (dateRange?: {
  start: any;
  end: any;
}) => {
  if (overtimeRefreshCallback) {
    overtimeRefreshCallback(dateRange);
  }
  if (typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent(APPROVAL_EVENT, { detail: 'ot' }));
};
