-- One page of the exercise library in a single round-trip.
--
-- The editors' library pickers (and the Exercise Library page) used to call
-- `search_exercise_ids` for the ranked page of ids, then fetch those rows with
-- their embeds in a second request. Every Supabase round-trip from the app
-- costs ~60–100ms with frequent spikes, so this returns the page's rows
-- directly: the same ranking, filters and total as `search_exercise_ids`
-- (which it calls), plus every listed exercise's row with the embeds the app
-- shapes (`exercise_category_links`, `exercise_unit_types`, `exercise_photos`)
-- and each one's variants in the same shape.
--
-- The result is a single jsonb object rather than a row set so the ranked
-- order (`ids`) travels with it; the caller reorders `rows` by `ids`.
--
--   { "total": 255,
--     "ids":   [uuid, ...],                 -- this page, best match first
--     "rows":  [exercise + embeds, ...] }   -- those exercises and all their
--                                           -- variants, in no particular order
--
-- SECURITY INVOKER: every table read here goes through the caller's RLS
-- policies, exactly as the PostgREST embeds did.
--
-- Idempotent.

CREATE OR REPLACE FUNCTION search_exercises_page(
  p_query        text    DEFAULT NULL,
  p_category_ids uuid[]  DEFAULT NULL,
  p_bases_only   boolean DEFAULT false,
  p_limit        integer DEFAULT 25,
  p_offset       integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH page AS (
    SELECT s.total, s.ids
    FROM search_exercise_ids(
      p_query, p_category_ids, p_bases_only, p_limit, p_offset
    ) AS s
  ),
  listed AS (
    SELECT e.*
    FROM exercises e, page
    WHERE e.id = ANY (page.ids)
       OR e.parent_id = ANY (page.ids)
  )
  SELECT jsonb_build_object(
    'total', page.total,
    'ids', to_jsonb(page.ids),
    'rows', coalesce(
      (
        SELECT jsonb_agg(
          to_jsonb(e) || jsonb_build_object(
            'exercise_category_links', coalesce(
              (SELECT jsonb_agg(jsonb_build_object('category_id', l.category_id))
                 FROM exercise_category_links l
                WHERE l.exercise_id = e.id),
              '[]'::jsonb),
            'exercise_unit_types', coalesce(
              (SELECT jsonb_agg(jsonb_build_object(
                        'unit_type_id', u.unit_type_id,
                        'position', u.position))
                 FROM exercise_unit_types u
                WHERE u.exercise_id = e.id),
              '[]'::jsonb),
            'exercise_photos', coalesce(
              (SELECT jsonb_agg(to_jsonb(p))
                 FROM exercise_photos p
                WHERE p.exercise_id = e.id),
              '[]'::jsonb)
          )
          ORDER BY e.name, e.id
        )
        FROM listed e
      ),
      '[]'::jsonb)
  )
  FROM page
$$;

REVOKE ALL ON FUNCTION search_exercises_page(text, uuid[], boolean, integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_exercises_page(text, uuid[], boolean, integer, integer)
  TO authenticated;
