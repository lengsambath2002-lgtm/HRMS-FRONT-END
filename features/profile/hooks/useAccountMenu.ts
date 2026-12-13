import { create } from 'zustand';

/**
 * The signed-in person and the account actions that live in the header (log out, the password and
 * account dialog, the full menu, the app download dialog). The header fills it in; the phone
 * Settings page (app/(summary)/account) reads it, so the actions exist in one place only.
 */
export type AccountMenu = {
  name: string;
  email?: string;
  role: string;
  photo?: string;
  openAccount: () => void;
  logout: () => void;
  openAllMenus?: () => void; // only when the full menu has more than the tab bar
  openMobileApp?: () => void; // only in a phone browser, not inside the app
  resetDemo?: () => void; // demo mode only
};

export const useAccountMenu = create<{
  menu: AccountMenu | null;
  setMenu: (menu: AccountMenu | null) => void;
}>((set) => ({
  menu: null,
  setMenu: (menu) => set({ menu })
}));
