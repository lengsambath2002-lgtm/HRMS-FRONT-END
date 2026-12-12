import { create } from 'zustand';

/** Title of the page on screen, set by PageHeader; the phone top bar shows it. */
export const usePageTitle = create<{
  title: string | null;
  setTitle: (title: string | null) => void;
}>((set) => ({
  title: null,
  setTitle: (title) => set({ title })
}));
