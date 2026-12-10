import { redirect } from 'next/navigation';

/** Annual leave entitlements are part of Leave operations now. */
export default function Page() {
  redirect('/admin/snp?tab=leave&sub=entitlements');
}
