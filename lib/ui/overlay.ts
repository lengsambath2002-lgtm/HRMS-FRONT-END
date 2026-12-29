/**
 * Helpers for windows from two libraries: NextUI (react-aria) modals and Radix dialogs. Each traps
 * focus its own way; when both trap at the same moment they pull focus back and forth until the
 * browser throws "Maximum call stack size exceeded". So:
 *   - never open a Radix dialog while a NextUI modal is still open or closing: use
 *     `whenNoNextUiModal(() => setOpen(true))` after closing the modal;
 *   - a window opened on top of another window uses the same library as the one below
 *     (see `isNextUiModalOpen`, used by components/ui/confirm.tsx).
 */

/** NextUI renders each open modal as a <section role="dialog"> (kept while its exit animation runs); Radix uses a <div>. */
const NEXTUI_MODAL = 'section[role="dialog"], section[role="alertdialog"]';

export function isNextUiModalOpen(): boolean {
  return (
    typeof document !== 'undefined' && !!document.querySelector(NEXTUI_MODAL)
  );
}

/**
 * Runs `fn` once no NextUI modal is in the page any more (its exit animation is over), or after
 * `timeout` ms at the latest.
 */
export function whenNoNextUiModal(fn: () => void, timeout = 1000) {
  if (typeof window === 'undefined') return fn();
  const start = performance.now();
  const tick = () => {
    if (!isNextUiModalOpen() || performance.now() - start > timeout) fn();
    else window.requestAnimationFrame(tick);
  };
  // first frame: let React apply the close before looking
  window.requestAnimationFrame(tick);
}
