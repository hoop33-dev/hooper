-- Server-side pagination for the coach portal's list pages and library
-- pickers (25 rows a page, 14 in the program editor's tray).
--
-- 1. Sort indexes. Every paged list orders by its existing column plus `id`
--    as a tie-breaker, so offset pages are stable when two rows share a name
--    or timestamp. These cover that ORDER BY so a page is an index range
--    rather than a sort of the whole table.
--
-- 2. Ranked exercise search. Exercise search used to run in the browser over
--    the whole library, ranked by `scoreMatch` (apps/web/.../exerciseFilter.ts):
--    exact name 4 > prefix 3 > word prefix 2 > letters in order 1. Paging it
--    means the ranking has to happen in the database, so `exercise_name_score`
--    reproduces it and `search_exercise_ids` returns one page of ids plus the
--    total. The caller then fetches those rows (with their embeds) by id and
--    keeps this order — PostgREST can't ORDER BY a computed rank, and relying
--    on a set-returning function's row order surviving PostgREST's embed joins
--    isn't guaranteed.
--
-- Idempotent.

-- ── 1. Sort indexes ───────────────────────────────────────────────

-- Athletes: profiles joined to user_roles (role = 'player'), A–Z.
CREATE INDEX IF NOT EXISTS idx_profiles_name_order
  ON profiles (first_name, last_name, id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_profile
  ON user_roles (role, profile_id);

CREATE INDEX IF NOT EXISTS idx_teams_name_order
  ON teams (name, id);

-- Programs: newest first, optionally narrowed by the Draft / Active pills.
CREATE INDEX IF NOT EXISTS idx_programs_updated_order
  ON programs (updated_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_programs_status_updated_order
  ON programs (status, updated_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_forms_updated_order
  ON forms (updated_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_session_templates_updated_order
  ON session_templates (updated_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_sequences_name_order
  ON sequences (name, id);

CREATE INDEX IF NOT EXISTS idx_packages_created_order
  ON packages (created_at DESC, id);

-- Category filter: the PK is (exercise_id, category_id), which can't serve
-- "which exercises are in these categories".
CREATE INDEX IF NOT EXISTS idx_exercise_category_links_category
  ON exercise_category_links (category_id, exercise_id);

-- ── 2. Ranked exercise search ─────────────────────────────────────

-- Mirrors scoreMatch(name, query) exactly:
--   empty query  → 0 (everything matches, unranked)
--   exact        → 4
--   prefix       → 3
--   word prefix  → 2   (name split on whitespace)
--   subsequence  → 1   (every query character appears in order, e.g. "ltrl"
--                       in "lateral"), built as a LIKE pattern '%l%t%r%l%'
--                       with LIKE's own metacharacters escaped
--   otherwise    → NULL (no match)
CREATE OR REPLACE FUNCTION exercise_name_score(p_name text, p_query text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  WITH v AS (
    SELECT lower(p_name) AS n,
           lower(btrim(coalesce(p_query, ''), E' \t\n\r')) AS q
  )
  SELECT CASE
    WHEN v.q = '' THEN 0
    WHEN v.n = v.q THEN 4
    WHEN left(v.n, length(v.q)) = v.q THEN 3
    WHEN EXISTS (
      SELECT 1
      FROM regexp_split_to_table(v.n, '\s+') AS w(word)
      WHERE left(w.word, length(v.q)) = v.q
    ) THEN 2
    WHEN v.n LIKE (
      SELECT '%' || string_agg(
               CASE WHEN c IN ('%', '_', '\') THEN '\' || c ELSE c END,
               '%' ORDER BY i
             ) || '%'
      FROM unnest(string_to_array(v.q, NULL)) WITH ORDINALITY AS t(c, i)
    ) THEN 1
    ELSE NULL
  END
  FROM v
$$;

-- One page of exercise ids, best match first, plus the total across all
-- pages. Runs as the caller, so the exercises RLS policies still decide what
-- they can see.
--
--   p_query         search text ('' / NULL = no search)
--   p_category_ids  the chosen category and all of its descendants (the
--                   caller expands the tree); NULL = any category
--   p_bases_only    the editors' pickers list base exercises only (variants
--                   are chosen in the measurement modal). The library page
--                   passes false and gets the rows its table shows: base
--                   exercises, plus any matching variant whose base didn't
--                   match (so searching a variant's own name still finds it,
--                   without listing it twice when its base matches too).
CREATE OR REPLACE FUNCTION search_exercise_ids(
  p_query        text    DEFAULT NULL,
  p_category_ids uuid[]  DEFAULT NULL,
  p_bases_only   boolean DEFAULT false,
  p_limit        integer DEFAULT 25,
  p_offset       integer DEFAULT 0
)
RETURNS TABLE(total integer, ids uuid[])
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH matched AS (
    SELECT e.id, e.parent_id, e.name,
           exercise_name_score(e.name, p_query) AS score
    FROM exercises e
    WHERE (NOT p_bases_only OR e.parent_id IS NULL)
      AND (
        p_category_ids IS NULL
        OR EXISTS (
          SELECT 1
          FROM exercise_category_links l
          WHERE l.exercise_id = e.id
            AND l.category_id = ANY (p_category_ids)
        )
      )
  ),
  hits AS (
    SELECT * FROM matched WHERE score IS NOT NULL
  ),
  listed AS (
    SELECT h.*
    FROM hits h
    WHERE h.parent_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM hits p WHERE p.id = h.parent_id)
  ),
  page AS (
    SELECT l.id, l.score, l.name
    FROM listed l
    ORDER BY l.score DESC, l.name, l.id
    LIMIT least(greatest(coalesce(p_limit, 25), 0), 100)
    OFFSET greatest(coalesce(p_offset, 0), 0)
  )
  SELECT
    (SELECT count(*)::integer FROM listed),
    coalesce(
      (SELECT array_agg(p.id ORDER BY p.score DESC, p.name, p.id) FROM page p),
      '{}'::uuid[]
    )
$$;

REVOKE ALL ON FUNCTION exercise_name_score(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION exercise_name_score(text, text) TO authenticated;

REVOKE ALL ON FUNCTION search_exercise_ids(text, uuid[], boolean, integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_exercise_ids(text, uuid[], boolean, integer, integer)
  TO authenticated;
