import { redirect } from 'next/navigation';

/** Attendance operations now live in Settings; old links land on the same tab there. */
export default function Page({
  searchParams
}: {
  searchParams: { tab?: string };
}) {
  const sub = searchParams?.tab
    ? `&sub=${encodeURIComponent(searchParams.tab)}`
    : '';
  redirect(`/admin/snp?tab=attendance${sub}`);
}
