-- The Next.js API talks to Postgres directly (as the table owner), never through the Supabase Data API.
-- Turn on RLS with no policies and remove anon/authenticated access, so no table is reachable with the
-- publishable/anon key. New tables must get the same treatment (see docs/BACKEND_MIGRATION.md).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t.tablename);
  END LOOP;
END $$;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- Uploaded files (was app.storage.root on the Spring server). Private: served through /api/files.
INSERT INTO storage.buckets (id, name, public) VALUES ('files', 'files', false)
ON CONFLICT (id) DO NOTHING;
