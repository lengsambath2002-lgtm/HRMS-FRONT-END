import { redirect } from 'next/navigation';

/** Leave balances are a tab of Leave operations now. */
export default function Page() {
  redirect('/admin/snp?tab=leave&sub=balances');
}
