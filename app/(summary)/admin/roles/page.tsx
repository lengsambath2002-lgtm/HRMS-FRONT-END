import { redirect } from 'next/navigation';

/** Roles & permissions now live in Settings. */
export default function RolesPage() {
  redirect('/admin/snp?tab=roles');
}
