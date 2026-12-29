import { route } from '@/lib/server/route';
import { ApiError, envelope } from '@/lib/server/http';
import { getAllCambodiaPublicHolidayBetween } from '@/lib/server/calendar/public-holiday-service';
import { isoDateParam } from '@/lib/server/calendar/util';

/** GET /api/holidays/get/all/holidays?start_date&end_date: the company's public holidays in the range. */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const startDate = isoDateParam(sp, 'start_date');
  const endDate = isoDateParam(sp, 'end_date');
  try {
    const holidays = await getAllCambodiaPublicHolidayBetween(
      user,
      startDate,
      endDate
    );
    return envelope({
      status: true,
      statusCode: 200,
      message: 'Get all holidays  successfully',
      payload: holidays
    });
  } catch (e) {
    // Java appended the exception text; unexpected (database) errors never leak theirs here
    const detail = e instanceof ApiError ? e.message : 'Something went wrong.';
    if (!(e instanceof ApiError)) console.error('[holidays] read failed', e);
    return envelope(
      {
        status: false,
        statusCode: 500,
        message: 'Fail to get all holidays: ' + detail
      },
      500
    );
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
