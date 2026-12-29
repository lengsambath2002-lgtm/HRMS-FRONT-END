import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { getNotificationById } from '@/lib/server/core/notification-service';
import { idParam } from '@/lib/server/calendar/util';

/** GET /api/notification/get/notification/{notificationId}: the raw NotificationDetailDto (no envelope). */
export const GET = route(async (_req, { user, params }) =>
  NextResponse.json(
    await getNotificationById(
      user,
      idParam(params.notificationId, 'notificationId')
    )
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
