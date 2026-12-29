-- Cutover: convert the old leave / overtime requests into the unified request system (docs/REQUESTS_DESIGN.md
-- "Cutover conversion"). Run ONCE by a person, after the data import has loaded the old rows into the
-- legacy schema (the dump's public.leave, leave_approvers, leave_manager_approvals, leave_history, overtime,
-- ot_approvers, overtime_manager_approvals, overtime_history renamed to legacy.*):
--
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/cutover/convert_leave_overtime.sql
--
-- One transaction. Idempotent while the legacy schema exists: rows already converted (form_request.legacy_source
-- / legacy_id) are skipped, and steps, events and notification links are only made for rows converted in this
-- run. Prints counts (RAISE NOTICE). Its last step drops the legacy schema.
--
-- Mapping (columns checked against supabase/migrations/20260101000001_baseline.sql, _000002, 20260102000001):
--   leave.status (text)       REQUEST→PENDING, PENDING→IN_APPROVAL, ACCEPTED→APPROVED, REJECTED, CANCELLED
--   overtime.status (ordinal) 0 PENDING→IN_APPROVAL, 1 ACCEPTED→APPROVED, 2 REJECTED, 3 REQUEST→PENDING, 4 CANCELLED
--   *_manager_approvals.status (LeaveStatus / OverTimeStatus ordinal) 1 → step APPROVED, 2 → REJECTED, else undecided
--   overtime.over_time_type   0 WEEK_DAY, 1 WEEKEND, 2 HOLIDAY
--   leave: leave_type_id, start/end_date, start/end_shift, days = work_day_fraction, file, cc = leave_referrers_id
--   overtime: start_date = end_date = overtime_date, start/end_time, minutes = end − start, cc = ot_referrers_id
--   submitted_at = leave.created_at | applied_date; overtime.created_date | request_date
--   decided_at = approved_date / rejected_date (else updated_at) for decided rows; decided_by = who made the last
--   history entry with that status
--   steps: *_approvers, level = the approver's user_manager.manager_level for the employee (then user id)
--   events: SUBMITTED at submitted_at + one per *_history row (APPROVED / REJECTED / CANCELLED, EDITED when the
--   dates/times changed)
--   user_notification.request_id of leave / overtime notifications → the new form_request id
-- The built-in forms are created for every company as lib/server/requests/forms.ts ensureBuiltInForms does
-- (fields_json '[]': the kind's system fields are merged in when the form is read).

BEGIN;

DO $$
DECLARE
  n bigint;
  now_local timestamp := (now() AT TIME ZONE 'Asia/Phnom_Penh')::timestamp;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'legacy') THEN
    RAISE NOTICE 'No legacy schema: nothing to convert.';
    RETURN;
  END IF;

  -- ------------------------------------------------------------------ built-in forms
  INSERT INTO public.request_form (org_id, name, icon, color, kind, fields_json, active, sort_order, created_at, updated_at,
                                   is_system, workflow_type)
  SELECT o.id, b.name, b.icon, b.color, b.kind, '[]', true, b.sort_order, now_local, now_local, true, b.workflow_type
  FROM public.organization o
  CROSS JOIN (VALUES
      ('Leave', 'calendar', '#2563EB', 'LEAVE', -3, 'LEAVE'),
      ('Overtime', 'clock', '#F59E0B', 'OVERTIME', -2, 'OVERTIME'),
      ('Attendance correction', 'clock', NULL, 'ATTENDANCE_CORRECTION', -1, 'ATTENDANCE')
    ) AS b(name, icon, color, kind, sort_order, workflow_type)
  ON CONFLICT (org_id, kind) WHERE kind IN ('LEAVE', 'OVERTIME', 'ATTENDANCE_CORRECTION') DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'built-in forms created: %', n;

  UPDATE public.request_form SET is_system = true, workflow_type = 'ATTENDANCE'
  WHERE kind = 'ATTENDANCE_CORRECTION' AND NOT is_system;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'attendance correction forms made built-in: %', n;

  CREATE TEMP TABLE conv (legacy_source varchar(10), legacy_id bigint, request_id bigint, PRIMARY KEY (legacy_source, legacy_id))
    ON COMMIT DROP;

  -- ------------------------------------------------------------------ leave → form_request
  WITH ins AS (
    INSERT INTO public.form_request (org_id, form_id, form_name, form_kind, form_color, fields_json, values_json, user_id,
        status, submitted_at, decided_at, decided_by_id, workflow_type, leave_type_id, start_date, end_date, start_shift,
        end_shift, days, file, cc_user_ids, updated_at, legacy_source, legacy_id)
    SELECT u.organization_id, f.id, f.name, 'LEAVE', f.color,
      json_build_array(
        json_build_object('key', 'leaveTypeId', 'label', 'Leave type', 'type', 'SELECT', 'required', true, 'system', true, 'fixed', true,
          'options', coalesce((SELECT json_agg(json_build_object('value', lt.id, 'label', lt.name) ORDER BY lt.name)
                               FROM public.leave_type lt WHERE lt.org_id IS NULL OR lt.org_id = u.organization_id), '[]'::json)),
        json_build_object('key', 'startDate', 'label', 'Start date', 'type', 'DATE', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'startShift', 'label', 'Start shift', 'type', 'SELECT', 'required', true, 'system', true, 'fixed', true,
          'options', json_build_array(json_build_object('value', '0', 'label', 'Morning'), json_build_object('value', '1', 'label', 'Afternoon'))),
        json_build_object('key', 'endDate', 'label', 'End date', 'type', 'DATE', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'endShift', 'label', 'End shift', 'type', 'SELECT', 'required', true, 'system', true, 'fixed', true,
          'options', json_build_array(json_build_object('value', '0', 'label', 'Morning'), json_build_object('value', '1', 'label', 'Afternoon'))),
        json_build_object('key', 'reason', 'label', 'Reason', 'type', 'TEXTAREA', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'file', 'label', 'Attachment', 'type', 'FILE', 'required', false, 'system', true, 'fixed', true)
      )::text,
      json_strip_nulls(json_build_object(
        'leaveTypeId', l.leave_type_id, 'startDate', l.start_date, 'endDate', l.end_date,
        'startShift', l.start_shift::text, 'endShift', l.end_shift::text, 'reason', l.reason, 'file', l.file,
        'referrerLoginIds', ref.login_id))::text,
      l.user_id,
      CASE l.status WHEN 'REQUEST' THEN 'PENDING' WHEN 'PENDING' THEN 'IN_APPROVAL' WHEN 'ACCEPTED' THEN 'APPROVED'
                    WHEN 'REJECTED' THEN 'REJECTED' WHEN 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END,
      coalesce(l.created_at, l.applied_date::timestamp),
      CASE l.status WHEN 'ACCEPTED' THEN coalesce(l.approved_date::timestamp, l.updated_at)
                    WHEN 'REJECTED' THEN coalesce(l.rejected_date::timestamp, l.updated_at)
                    WHEN 'CANCELLED' THEN l.updated_at END,
      CASE WHEN l.status IN ('ACCEPTED', 'REJECTED') THEN
        (SELECT h.modified_by_id FROM legacy.leave_history h
         WHERE h.leave_id = l.id AND h.current_status = l.status
           AND EXISTS (SELECT 1 FROM public.users x WHERE x.id = h.modified_by_id)
         ORDER BY h.modification_timestamp DESC, h.id DESC LIMIT 1) END,
      'LEAVE', l.leave_type_id, l.start_date, l.end_date, l.start_shift, l.end_shift, l.work_day_fraction, l.file,
      CASE WHEN l.leave_referrers_id IS NOT NULL AND l.leave_referrers_id <> l.user_id THEN ARRAY[l.leave_referrers_id] END,
      coalesce(l.updated_at, l.created_at, l.applied_date::timestamp), 'LEAVE', l.id
    FROM legacy.leave l
    JOIN public.users u ON u.id = l.user_id
    JOIN public.request_form f ON f.org_id = u.organization_id AND f.kind = 'LEAVE'
    LEFT JOIN public.users ref ON ref.id = l.leave_referrers_id
    WHERE u.organization_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.form_request x WHERE x.legacy_source = 'LEAVE' AND x.legacy_id = l.id)
    RETURNING legacy_source, legacy_id, id
  )
  INSERT INTO conv SELECT legacy_source, legacy_id, id FROM ins;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'leave requests converted: %', n;
  SELECT count(*) INTO n FROM legacy.leave l
  WHERE NOT EXISTS (SELECT 1 FROM public.form_request x WHERE x.legacy_source = 'LEAVE' AND x.legacy_id = l.id);
  RAISE NOTICE 'leave requests NOT converted (employee without company): %', n;

  -- leave approvers → steps
  INSERT INTO public.form_request_step (request_id, level, approver_id, decision, comment, decided_at, created_at)
  SELECT c.request_id,
         row_number() OVER (PARTITION BY la.leave_id ORDER BY coalesce(ml.level, 99), la.user_id),
         la.user_id,
         CASE lma.status WHEN 1 THEN 'APPROVED' WHEN 2 THEN 'REJECTED' END,
         NULL,
         CASE WHEN lma.status IN (1, 2) THEN coalesce(l.updated_at, l.created_at) END,
         coalesce(l.created_at, l.applied_date::timestamp)
  FROM legacy.leave_approvers la
  JOIN conv c ON c.legacy_source = 'LEAVE' AND c.legacy_id = la.leave_id
  JOIN legacy.leave l ON l.id = la.leave_id
  JOIN public.users a ON a.id = la.user_id
  LEFT JOIN legacy.leave_manager_approvals lma ON lma.leave_id = la.leave_id AND lma.manager_id = la.user_id
  LEFT JOIN LATERAL (SELECT min(um.manager_level) AS level FROM public.user_manager um
                     WHERE um.user_id = l.user_id AND um.manager_id = la.user_id) ml ON true;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'leave approval steps: %', n;

  -- leave history → events
  INSERT INTO public.form_request_event (request_id, at, actor_id, action, previous_status, current_status, previous_values,
                                         current_values, reason)
  SELECT c.request_id, r.submitted_at, r.user_id, 'SUBMITTED', NULL, 'PENDING', NULL,
         json_build_object('leaveTypeId', r.leave_type_id, 'startDate', r.start_date, 'endDate', r.end_date, 'days', r.days)::text, NULL
  FROM conv c JOIN public.form_request r ON r.id = c.request_id
  WHERE c.legacy_source = 'LEAVE';
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'leave SUBMITTED events: %', n;

  INSERT INTO public.form_request_event (request_id, at, actor_id, action, previous_status, current_status, previous_values,
                                         current_values, reason)
  SELECT c.request_id, h.modification_timestamp,
         CASE WHEN EXISTS (SELECT 1 FROM public.users x WHERE x.id = h.modified_by_id) THEN h.modified_by_id END,
         CASE
           WHEN h.previous_start_date IS DISTINCT FROM h.current_start_date OR h.previous_end_date IS DISTINCT FROM h.current_end_date
             OR h.previous_work_day_fraction IS DISTINCT FROM h.current_work_day_fraction THEN 'EDITED'
           WHEN h.current_status = 'CANCELLED' THEN 'CANCELLED'
           WHEN h.current_status = 'REJECTED' THEN 'REJECTED'
           WHEN h.current_status IN ('ACCEPTED', 'PENDING') AND h.previous_status IS DISTINCT FROM h.current_status THEN 'APPROVED'
           WHEN h.current_status = 'ACCEPTED' THEN 'APPROVED'
           ELSE 'EDITED'
         END,
         CASE h.previous_status WHEN 'REQUEST' THEN 'PENDING' WHEN 'PENDING' THEN 'IN_APPROVAL' WHEN 'ACCEPTED' THEN 'APPROVED'
                                ELSE h.previous_status END,
         CASE h.current_status WHEN 'REQUEST' THEN 'PENDING' WHEN 'PENDING' THEN 'IN_APPROVAL' WHEN 'ACCEPTED' THEN 'APPROVED'
                               ELSE h.current_status END,
         json_build_object('startDate', h.previous_start_date, 'endDate', h.previous_end_date, 'days', h.previous_work_day_fraction)::text,
         json_build_object('startDate', h.current_start_date, 'endDate', h.current_end_date, 'days', h.current_work_day_fraction)::text,
         left(h.modification_reason, 500)
  FROM legacy.leave_history h
  JOIN conv c ON c.legacy_source = 'LEAVE' AND c.legacy_id = h.leave_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'leave history events: %', n;

  -- ------------------------------------------------------------------ overtime → form_request
  WITH ins AS (
    INSERT INTO public.form_request (org_id, form_id, form_name, form_kind, form_color, fields_json, values_json, user_id,
        status, submitted_at, decided_at, decided_by_id, workflow_type, start_date, end_date, start_time, end_time, minutes,
        overtime_type, cc_user_ids, updated_at, legacy_source, legacy_id)
    SELECT u.organization_id, f.id, f.name, 'OVERTIME', f.color,
      json_build_array(
        json_build_object('key', 'overtimeDate', 'label', 'Overtime date', 'type', 'DATE', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'startTime', 'label', 'Start time', 'type', 'TIME', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'endTime', 'label', 'End time', 'type', 'TIME', 'required', true, 'system', true, 'fixed', true),
        json_build_object('key', 'overTimeType', 'label', 'Overtime type', 'type', 'SELECT', 'required', false, 'system', true, 'fixed', true,
          'options', json_build_array(json_build_object('value', 'WEEK_DAY', 'label', 'Weekday'),
                                      json_build_object('value', 'WEEKEND', 'label', 'Weekend'),
                                      json_build_object('value', 'HOLIDAY', 'label', 'Holiday'))),
        json_build_object('key', 'reason', 'label', 'Reason', 'type', 'TEXTAREA', 'required', true, 'system', true, 'fixed', true)
      )::text,
      json_strip_nulls(json_build_object(
        'overtimeDate', o.overtime_date, 'startTime', to_char(o.start_time, 'HH24:MI'), 'endTime', to_char(o.end_time, 'HH24:MI'),
        'overTimeType', CASE o.over_time_type WHEN 0 THEN 'WEEK_DAY' WHEN 1 THEN 'WEEKEND' WHEN 2 THEN 'HOLIDAY' END,
        'reason', o.reason, 'referrerLoginIds', ref.login_id))::text,
      o.user_id,
      CASE o.status WHEN 0 THEN 'IN_APPROVAL' WHEN 1 THEN 'APPROVED' WHEN 2 THEN 'REJECTED' WHEN 3 THEN 'PENDING'
                    WHEN 4 THEN 'CANCELLED' ELSE 'PENDING' END,
      coalesce(o.created_date, o.request_date::timestamp),
      CASE o.status WHEN 1 THEN coalesce(o.approved_date::timestamp, o.last_updated_date)
                    WHEN 2 THEN coalesce(o.rejected_date::timestamp, o.last_updated_date)
                    WHEN 4 THEN o.last_updated_date END,
      CASE WHEN o.status IN (1, 2) THEN
        (SELECT h.modified_by_id FROM legacy.overtime_history h
         WHERE h.overtime_id = o.id AND h.current_status = CASE o.status WHEN 1 THEN 'ACCEPTED' ELSE 'REJECTED' END
           AND EXISTS (SELECT 1 FROM public.users x WHERE x.id = h.modified_by_id)
         ORDER BY h.modification_timestamp DESC, h.id DESC LIMIT 1) END,
      'OVERTIME', o.overtime_date, o.overtime_date, o.start_time, o.end_time,
      greatest(0, (extract(epoch FROM (o.end_time - o.start_time)) / 60)::int),
      CASE o.over_time_type WHEN 0 THEN 'WEEK_DAY' WHEN 1 THEN 'WEEKEND' WHEN 2 THEN 'HOLIDAY' END,
      CASE WHEN o.ot_referrers_id IS NOT NULL AND o.ot_referrers_id <> o.user_id THEN ARRAY[o.ot_referrers_id] END,
      coalesce(o.last_updated_date, o.created_date, o.request_date::timestamp), 'OVERTIME', o.id
    FROM legacy.overtime o
    JOIN public.users u ON u.id = o.user_id
    JOIN public.request_form f ON f.org_id = u.organization_id AND f.kind = 'OVERTIME'
    LEFT JOIN public.users ref ON ref.id = o.ot_referrers_id
    WHERE u.organization_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.form_request x WHERE x.legacy_source = 'OVERTIME' AND x.legacy_id = o.id)
    RETURNING legacy_source, legacy_id, id
  )
  INSERT INTO conv SELECT legacy_source, legacy_id, id FROM ins;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'overtime requests converted: %', n;
  SELECT count(*) INTO n FROM legacy.overtime o
  WHERE NOT EXISTS (SELECT 1 FROM public.form_request x WHERE x.legacy_source = 'OVERTIME' AND x.legacy_id = o.id);
  RAISE NOTICE 'overtime requests NOT converted (employee without company): %', n;

  -- overtime approvers → steps
  INSERT INTO public.form_request_step (request_id, level, approver_id, decision, comment, decided_at, created_at)
  SELECT c.request_id,
         row_number() OVER (PARTITION BY oa.over_time_id ORDER BY coalesce(ml.level, 99), oa.user_id),
         oa.user_id,
         CASE oma.status WHEN 1 THEN 'APPROVED' WHEN 2 THEN 'REJECTED' END,
         NULL,
         CASE WHEN oma.status IN (1, 2) THEN coalesce(o.last_updated_date, o.created_date) END,
         coalesce(o.created_date, o.request_date::timestamp)
  FROM legacy.ot_approvers oa
  JOIN conv c ON c.legacy_source = 'OVERTIME' AND c.legacy_id = oa.over_time_id
  JOIN legacy.overtime o ON o.id = oa.over_time_id
  JOIN public.users a ON a.id = oa.user_id
  LEFT JOIN legacy.overtime_manager_approvals oma ON oma.overtime_id = oa.over_time_id AND oma.manager_id = oa.user_id
  LEFT JOIN LATERAL (SELECT min(um.manager_level) AS level FROM public.user_manager um
                     WHERE um.user_id = o.user_id AND um.manager_id = oa.user_id) ml ON true;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'overtime approval steps: %', n;

  -- overtime history → events
  INSERT INTO public.form_request_event (request_id, at, actor_id, action, previous_status, current_status, previous_values,
                                         current_values, reason)
  SELECT c.request_id, r.submitted_at, r.user_id, 'SUBMITTED', NULL, 'PENDING', NULL,
         json_build_object('startDate', r.start_date, 'startTime', r.start_time, 'endTime', r.end_time, 'minutes', r.minutes,
                           'overtimeType', r.overtime_type)::text, NULL
  FROM conv c JOIN public.form_request r ON r.id = c.request_id
  WHERE c.legacy_source = 'OVERTIME';
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'overtime SUBMITTED events: %', n;

  INSERT INTO public.form_request_event (request_id, at, actor_id, action, previous_status, current_status, previous_values,
                                         current_values, reason)
  SELECT c.request_id, h.modification_timestamp,
         CASE WHEN EXISTS (SELECT 1 FROM public.users x WHERE x.id = h.modified_by_id) THEN h.modified_by_id END,
         CASE
           WHEN h.previous_start_time IS DISTINCT FROM h.current_start_time OR h.previous_end_time IS DISTINCT FROM h.current_end_time
             OR h.previous_overtime_date IS DISTINCT FROM h.current_overtime_date THEN 'EDITED'
           WHEN h.current_status = 'CANCELLED' THEN 'CANCELLED'
           WHEN h.current_status = 'REJECTED' THEN 'REJECTED'
           WHEN h.current_status IN ('ACCEPTED', 'PENDING') THEN 'APPROVED'
           ELSE 'EDITED'
         END,
         CASE h.previous_status WHEN 'REQUEST' THEN 'PENDING' WHEN 'PENDING' THEN 'IN_APPROVAL' WHEN 'ACCEPTED' THEN 'APPROVED'
                                ELSE h.previous_status END,
         CASE h.current_status WHEN 'REQUEST' THEN 'PENDING' WHEN 'PENDING' THEN 'IN_APPROVAL' WHEN 'ACCEPTED' THEN 'APPROVED'
                               ELSE h.current_status END,
         json_build_object('startDate', h.previous_overtime_date, 'startTime', h.previous_start_time, 'endTime', h.previous_end_time,
                           'duration', h.previous_duration)::text,
         json_build_object('startDate', h.current_overtime_date, 'startTime', h.current_start_time, 'endTime', h.current_end_time,
                           'duration', h.current_duration)::text,
         left(h.modification_reason, 500)
  FROM legacy.overtime_history h
  JOIN conv c ON c.legacy_source = 'OVERTIME' AND c.legacy_id = h.overtime_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'overtime history events: %', n;

  -- ------------------------------------------------------------------ notifications point at the new rows
  -- Leave and overtime notifications carry the old leave / overtime id in request_id. Board, form-request
  -- (status BOARD) and attendance reminder (status REMINDER) notifications are left alone. Overtime ones have
  -- an overtime type (or OVERTIME) as their type; every other request notification is a leave one.
  UPDATE public.user_notification un SET request_id = c.request_id
  FROM conv c
  WHERE c.legacy_source = 'OVERTIME' AND un.request_id = c.legacy_id
    AND un.status NOT IN ('BOARD', 'REMINDER')
    AND un.type IN ('WEEK_DAY', 'WEEKEND', 'HOLIDAY', 'OVERTIME');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'overtime notifications relinked: %', n;

  UPDATE public.user_notification un SET request_id = c.request_id
  FROM conv c
  WHERE c.legacy_source = 'LEAVE' AND un.request_id = c.legacy_id
    AND un.status NOT IN ('BOARD', 'REMINDER')
    AND un.type NOT IN ('WEEK_DAY', 'WEEKEND', 'HOLIDAY', 'OVERTIME', 'FORM_REQUEST', 'FORM_DECIDED');
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'leave notifications relinked: %', n;
END $$;

-- The old tables are converted: drop them (rerunning the script afterwards does nothing).
DROP SCHEMA IF EXISTS legacy CASCADE;

COMMIT;
