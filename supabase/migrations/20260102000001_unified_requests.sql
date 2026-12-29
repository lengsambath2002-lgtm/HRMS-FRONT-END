-- One request system for every document: HR builds the forms (Leave and Overtime are built-in form kinds),
-- every submission is a form_request, every approval a form_request_step. See docs/REQUESTS_DESIGN.md.
-- The old leave/overtime tables stay (read-only) until the cutover script has converted their rows.

-- Forms: built-in kinds are LEAVE, OVERTIME, ATTENDANCE_CORRECTION; CUSTOM forms are HR's own.
ALTER TABLE public.request_form ADD COLUMN IF NOT EXISTS is_system boolean NOT NULL DEFAULT false;
-- which org approval workflow decides it: LEAVE | OVERTIME | ATTENDANCE | HR_REQUEST
ALTER TABLE public.request_form ADD COLUMN IF NOT EXISTS workflow_type character varying(20) NOT NULL DEFAULT 'HR_REQUEST';
CREATE UNIQUE INDEX IF NOT EXISTS ux_request_form_builtin_kind ON public.request_form (org_id, kind)
    WHERE kind IN ('LEAVE', 'OVERTIME', 'ATTENDANCE_CORRECTION');

-- Submissions: typed copies of the values the kind needs for balances, attendance, calendars and reports.
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS workflow_type character varying(20) NOT NULL DEFAULT 'HR_REQUEST';
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS leave_type_id character varying(36) REFERENCES public.leave_type(id);
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS start_date date;
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS end_date date;
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS start_shift smallint;          -- leave: 0 morning, 1 afternoon (WorkShift ordinal)
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS end_shift smallint;
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS days double precision;          -- leave: working days taken
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS start_time time(6) without time zone;  -- overtime
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS end_time time(6) without time zone;
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS minutes integer;                -- overtime: duration
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS overtime_type character varying(10); -- WEEK_DAY | WEEKEND | HOLIDAY
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS file character varying(255);
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS cc_user_ids bigint[];           -- referrers: told, don't decide
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS updated_at timestamp(6) without time zone;
-- where a converted row came from (LEAVE / OVERTIME + old id), so old notifications and links still resolve
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS legacy_source character varying(10);
ALTER TABLE public.form_request ADD COLUMN IF NOT EXISTS legacy_id bigint;
CREATE UNIQUE INDEX IF NOT EXISTS ux_form_request_legacy ON public.form_request (legacy_source, legacy_id)
    WHERE legacy_source IS NOT NULL;
CREATE INDEX IF NOT EXISTS form_request_kind_period_idx ON public.form_request (org_id, form_kind, status, start_date, end_date);
CREATE INDEX IF NOT EXISTS form_request_user_kind_idx ON public.form_request (user_id, form_kind, start_date);
CREATE INDEX IF NOT EXISTS form_request_form_idx ON public.form_request (form_id);

-- Steps: who decided for whom (delegation) and when the step was created.
ALTER TABLE public.form_request_step ADD COLUMN IF NOT EXISTS acted_by_id bigint REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.form_request_step ADD COLUMN IF NOT EXISTS created_at timestamp(6) without time zone;

-- History of every change (replaces leave_history / overtime_history).
CREATE TABLE IF NOT EXISTS public.form_request_event (
    id bigserial PRIMARY KEY,
    request_id bigint NOT NULL REFERENCES public.form_request(id) ON DELETE CASCADE,
    at timestamp(6) without time zone NOT NULL,
    actor_id bigint REFERENCES public.users(id) ON DELETE SET NULL,
    action character varying(20) NOT NULL,  -- SUBMITTED | APPROVED | REJECTED | CANCELLED | EDITED | REOPENED
    previous_status character varying(20),
    current_status character varying(20),
    previous_values text,                   -- JSON of the typed values before an edit
    current_values text,
    reason character varying(500)
);
CREATE INDEX IF NOT EXISTS form_request_event_request_idx ON public.form_request_event (request_id, at);

ALTER TABLE public.form_request_event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.form_request_event FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
