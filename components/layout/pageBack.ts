import { create } from 'zustand';

/**
 * The page's "back" link, set by PageHeader `back`; the phone top bar shows it as a back button
 * before the page title (desktop shows it above the title in the page itself).
 */
export const usePageBack = create<{
  back: { href: string; label: string } | null;
  setBack: (back: { href: string; label: string } | null) => void;
}>((set) => ({
  back: null,
  setBack: (back) => set({ back })
}));
