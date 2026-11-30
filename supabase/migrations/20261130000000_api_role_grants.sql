-- Grant the Supabase API roles access to the public schema explicitly, and
-- make the defaults for future objects the same in every environment.
--
-- Every earlier migration relied on the privileges Supabase gives new projects
-- by default (anon / authenticated / service_role get ALL on objects created
-- by postgres). Projects created with "automatically expose new tables" off
-- never get those defaults, so on such a project every PostgREST query failed
-- with "permission denied" (e.g. the billing portal could not read profiles)
-- and edge functions using service_role broke too.
--
-- Because this migration runs in every environment, it also sets the
-- defaults explicitly, so dev and prod behave identically from here on:
--
--   * authenticated / service_role: ALL on base tables. Row access is still
--     decided by RLS — every table in public has RLS enabled.
--   * anon: no table or view privileges at all. No public-schema RLS policy
--     targets anon, so it could never read a row anyway; signed-out flows go
--     through explicitly granted functions (get_public_package, ...). Keeping
--     anon off by default means a future view that runs as its owner (not
--     security_invoker) can't leak rows to signed-out callers through
--     PostgREST just because a migration forgot to revoke anon.
--   * Views: SELECT only for authenticated (every existing view already
--     intended exactly that). A *new* view inherits ALL for authenticated
--     from the defaults below, so new owner-run views are checked in CI
--     (scripts/check-db-migrations.mjs) for an explicit REVOKE.
--   * Functions: unchanged. Postgres lets PUBLIC execute new functions, and
--     the ones that revoke that already grant EXECUTE to the right roles.
--
-- Idempotent.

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
      'GRANT ALL ON TABLE public.%I TO authenticated, service_role',
      t.relname
    );
  END LOOP;
END
$$;

-- Views: read-only for authenticated (nothing writes through a view). Where
-- Supabase's defaults had already granted ALL, this narrows it so every
-- environment matches.
DO $$
DECLARE
  v record;
BEGIN
  FOR v IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
  LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', v.relname);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v.relname);
  END LOOP;
END
$$;

-- anon: nothing on tables, views or sequences (removes Supabase's defaults
-- where a project had them).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- service_role is the trusted server role: full access to everything.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Future objects created by migrations (run as postgres).
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON SEQUENCES TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
