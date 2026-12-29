import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import {
  CalendarificError,
  syncHolidaysForYear
} from '@/lib/server/calendar/public-holiday-service';
import { intParam } from '@/lib/server/calendar/util';

/** POST /api/public_holidays/sync?year: syncs Cambodia's public holidays of the year from Calendarific (holidays.manage). */
export const POST = route(async (req, { user }) => {
  const year = intParam(req.nextUrl.searchParams, 'year');
  if (year < 2000 || year > 2100) {
    return envelope(
      {
        status: false,
        statusCode: 400,
        message: 'Year must be between 2000 and 2100'
      },
      400
    );
  }
  try {
    const synced = await syncHolidaysForYear(user, year);
    return envelope({
      status: true,
      statusCode: 200,
      message: `Synced ${synced.length} public holidays for year ${year}`,
      payload: synced
    });
  } catch (e) {
    if (!(e instanceof CalendarificError)) throw e; // e.g. no permission: 403
    // the request URL holds the API key: only the kind of error and the status are logged
    console.warn(
      `[holidays] Holiday sync for ${year} failed: ${e.message}${
        e.httpStatus ? ' ' + e.httpStatus : ''
      }`
    );
    return envelope(
      {
        status: false,
        statusCode: 502,
        message:
          'Could not get the holidays from the holiday calendar. Try again later.'
      },
      502
    );
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
