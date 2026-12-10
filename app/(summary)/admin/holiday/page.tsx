import { redirect } from 'next/navigation';

/** Holidays are part of the company calendar now. */
export default function Page() {
  redirect('/calendar');
}
