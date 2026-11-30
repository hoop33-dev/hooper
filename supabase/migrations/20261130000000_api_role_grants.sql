-- Grant the Supabase API roles access to the public schema explicitly.
--
-- Every earlier migration relied on the privileges Supabase gives new projects
-- by default (anon / authenticated / service_role get ALL on tables created by
-- postgres). Projects created with "automatically expose new tables" off never
-- get those defaults, so on such a project every PostgREST query failed with
-- "permission denied" (e.g. the billing portal could not read profiles) and
-- edge functions using service_role broke too.
--
-- This restores exactly the standard Supabase grants, so all environments
-- behave the same. Row access is still decided by RLS: every table in public
-- has RLS enabled.
--
-- Views are deliberately excluded for anon/authenticated: each view already
-- has an explicit, narrower GRANT SELECT ... TO authenticated (and some
-- REVOKE ... FROM anon), and a blanket grant would undo those.
--
-- Functions are left alone: Postgres lets PUBLIC execute new functions, and
-- the functions that revoke that already grant EXECUTE to the right roles.
-- Idempotent: a no-op on projects that already have the default grants.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Base tables (incl. partitioned) — not views.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format(
      'GRANT ALL ON TABLE public.%I TO anon, authenticated, service_role',
      t.relname
    );
  END LOOP;
END
$$;

-- service_role is the trusted server role: full access to everything.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Future objects created by migrations (run as postgres) get the same
-- defaults Supabase normally applies, so new tables work in every project.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
