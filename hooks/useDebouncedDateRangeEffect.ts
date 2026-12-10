'use client';

import { useEffect, useRef } from 'react';
import { isValidDateRangeForApiCall } from '@/lib/dateRangeUtils';

const DEFAULT_DEBOUNCE_MS = 400;

export type DateRangeLike =
  | {
      start?: { year?: number; month?: number; day?: number } | null;
      end?: { year?: number; month?: number; day?: number } | null;
    }
  | null
  | undefined;

export interface UseDebouncedDateRangeEffectOptions {
  /** Only run fetch when true (e.g. after initial state restored). Default true. */
  isReady?: boolean;
  /** Debounce delay in ms. Default 400. */
  debounceMs?: number;
  /** Extra dependency array; effect runs when date or these change. */
  deps?: React.DependencyList;
}

/**
 * Runs a fetch only when:
 * - isReady is true (component state fully initialized),
 * - date range has both start/end and allowed years (start > end still triggers API; API can return error).
 * Debounces rapid changes. When range is invalid/cleared, calls resetData and does not call fetch.
 */
export function useDebouncedDateRangeEffect(
  date: DateRangeLike,
  fetchFn: () => void | Promise<void>,
  resetData: () => void,
  options: UseDebouncedDateRangeEffectOptions = {}
): void {
  const {
    isReady = true,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    deps = []
  } = options;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const fetchRef = useRef(fetchFn);
  const resetRef = useRef(resetData);
  fetchRef.current = fetchFn;
  resetRef.current = resetData;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isReady) return;

    const valid = isValidDateRangeForApiCall(date);

    if (!valid) {
      resetRef.current();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (!isMountedRef.current) return;
      void Promise.resolve(fetchRef.current());
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isReady, date, debounceMs, ...deps]);
}
