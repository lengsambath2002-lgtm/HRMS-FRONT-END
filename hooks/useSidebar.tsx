import { create } from 'zustand';

interface SidebarStore {
  isMinimized: boolean;
  toggle: () => void;
  /** The menu drawer on small screens, where the sidebar is hidden. */
  isMobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  /**
   * How many sidebars are mounted; the top bar offers the menu button while there is one. A count, not a flag:
   * a layout that is mounted again must not lose the menu when the old copy unmounts after the new one mounted.
   */
  menuCount: number;
  addMenu: () => void;
  removeMenu: () => void;
  /** Menu labels the signed-in user may open; null until roles and permissions have loaded. */
  allowedLabels: Set<string> | null;
  setAllowedLabels: (labels: Set<string> | null) => void;
}

export const useSidebar = create<SidebarStore>((set) => ({
  isMinimized: false,
  toggle: () => set((state) => ({ isMinimized: !state.isMinimized })),
  isMobileOpen: false,
  setMobileOpen: (open) => set({ isMobileOpen: open }),
  menuCount: 0,
  addMenu: () => set((s) => ({ menuCount: s.menuCount + 1 })),
  removeMenu: () => set((s) => ({ menuCount: Math.max(0, s.menuCount - 1) })),
  allowedLabels: null,
  setAllowedLabels: (labels) => set({ allowedLabels: labels })
}));
