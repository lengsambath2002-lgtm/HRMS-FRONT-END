import { redirect } from 'next/navigation';

/** User Management is now the Accounts tab of Employee Management; old links land there. */
export default function Page() {
  redirect('/admin/employees?tab=accounts');
}
