-- Integration fixes after the Next.js backend port.

-- 1. "Sync now" for ZKTeco terminals: the API (Vercel) cannot reach the office network, so
--    POST /api/v1/checkin/machines/sync records the request here and the office agent (scripts/zk-agent),
--    polling GET /api/v1/checkin/machine/config, reads the terminal. RLS is already on for this table.
ALTER TABLE public.attendance_machine ADD COLUMN IF NOT EXISTS sync_requested_at timestamp(6) without time zone;
ALTER TABLE public.attendance_machine ADD COLUMN IF NOT EXISTS sync_period character varying(10);

-- 2. Missing indexes: per-event lookups on the calendar link tables, and attendance exceptions per person/day
--    (attendance reports and penalties).
CREATE INDEX IF NOT EXISTS ix_calendar_event_attendee_event ON public.calendar_event_attendee (event_id);
CREATE INDEX IF NOT EXISTS ix_calendar_event_unit_event ON public.calendar_event_unit (event_id);
CREATE INDEX IF NOT EXISTS ix_att_except_user_start ON public.att_except (user_id, start_date);

-- 3. Unused table: holidays (only HolidayService read it and nothing called it; public holidays live in
--    public_holidays). Empty and not referenced by any foreign key when this was written.
DROP TABLE IF EXISTS public.holidays;
