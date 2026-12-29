-- Tables the app no longer uses.

-- Company policies: the feature was removed (CompanyPolicyController/Service/Model deleted on main).
DROP TABLE IF EXISTS public.company_policy;

-- Old leave and overtime requests: replaced by form_request (docs/REQUESTS_DESIGN.md). They leave the public
-- schema now; at cutover the old rows are loaded into these legacy tables, converted by
-- supabase/cutover/convert_leave_overtime.sql, and the legacy schema is dropped at the end of that script.
-- The legacy schema is not exposed through the Data API.
CREATE SCHEMA IF NOT EXISTS legacy;
REVOKE ALL ON SCHEMA legacy FROM anon, authenticated, public;

ALTER TABLE IF EXISTS public.leave_approvers SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.leave_manager_approvals SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.leave_history SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.leave SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.ot_approvers SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.overtime_manager_approvals SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.overtime_history SET SCHEMA legacy;
ALTER TABLE IF EXISTS public.overtime SET SCHEMA legacy;
