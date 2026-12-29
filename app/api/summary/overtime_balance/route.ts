import { route } from '@/lib/server/route';
import { envelope, ok } from '@/lib/server/http';
import { getOvertimeBalanceByMonthYear } from '@/lib/server/overtime/overtime-balance-service';
import { caught, requiredIntParam } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/overtime_balance?month&year — {status:false, "Not found"} when no record. */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const month = requiredIntParam(sp, 'month');
  const year = requiredIntParam(sp, 'year');
  return caught(
    async () => {
      const dto = await getOvertimeBalanceByMonthYear(user, month, year);
      if (dto == null)
        return envelope({
          status: false,
          statusCode: 200,
          message: 'Not found'
        });
      return ok(dto, 'Get overtime balance successfully');
    },
    (e) => ({
      status: 500,
      message: 'Fail to get overtime balance: ' + e.message
    })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
