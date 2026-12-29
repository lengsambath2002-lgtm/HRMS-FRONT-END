/**
 * NextUI Modal look for the request dialogs (docs/UI_REVIEW.md §3.5 Dialog): with placement="auto"
 * it is a bottom sheet on phones (rounded top, 92dvh, safe-area footer) and a centred window from sm
 * up (85dvh), with the 40px close button and the shared padding.
 *
 *   <Modal placement="auto" scrollBehavior="inside" classNames={REQUEST_MODAL_CLASSES} …>
 *
 * NextUI is kept here (not the Radix Dialog) because the forms inside use NextUI Select / date
 * fields, whose popovers would be treated as "outside" clicks by a Radix dialog.
 */
export const REQUEST_MODAL_CLASSES = {
  base: 'max-sm:m-0 max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl sm:max-h-[85dvh] rounded-2xl',
  header: 'px-4 py-4 sm:px-6',
  body: 'px-4 py-4 sm:px-6 sm:py-5',
  footer:
    'border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-3',
  closeButton:
    'right-2 top-2 h-10 w-10 text-muted-foreground hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10'
};
