import { redirect } from 'next/navigation';

/** Old address of the approvals inbox: it now lives at /admin/leavems and /admin/otms. */
export default function ApprovalsPage({
  searchParams
}: {
  searchParams: { type?: string };
}) {
  redirect(
    searchParams?.type === 'overtime' ? '/admin/otms' : '/admin/leavems'
  );
}
