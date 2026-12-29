import { NextResponse } from 'next/server';
import { sql } from '@/lib/server/db';

/** Same address as Spring Actuator's health check: {"status":"UP"} when the database answers. */
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await sql`select 1`;
    return NextResponse.json({ status: 'UP' });
  } catch {
    return NextResponse.json({ status: 'DOWN' }, { status: 503 });
  }
}
