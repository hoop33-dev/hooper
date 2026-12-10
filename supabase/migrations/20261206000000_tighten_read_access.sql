-- ============================================================
-- Hooper: scope SELECT access to what each caller should see
-- ============================================================
-- Until now every signed-in user could read every row of these tables
-- (SELECT policies of USING (true)): any athlete could read every coach's
-- programs, and every athlete's session history, logged sets and check-in
-- answers. This replaces those policies with:
--
--   coaches      everything (is_coach() — coaches are staff, see
--                20261021010000_coaches_manage_all)
--   athletes     their own history, and the programs assigned to them
--                (directly, via a team, or via a purchased package) down
--                to the exercises, styles and check-in forms those use
--   parents      the same, for their actively linked children
--   others       nothing
--
-- Coach-only libraries (session/block templates, sequences, program
-- sources) become coach-only to read. Reference data (regions, unit types,
-- exercise categories and unit links) stays readable by every signed-in
-- user. Writes are unchanged.
--
-- Access is computed by SECURITY DEFINER set-returning helpers, used as
-- `col IN (SELECT helper())` so each runs once per query (not per row) and
-- doesn't re-enter these tables' own policies.

-- ── Helpers ──────────────────────────────────────────────────

-- The caller and their actively linked children: whose athlete data the
-- caller may read.
CREATE OR REPLACE FUNCTION my_athlete_profile_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT get_auth_profile_id()
  UNION
  SELECT l.player_profile_id
  FROM parent_player_links l
  WHERE l.parent_profile_id = get_auth_profile_id()
    AND l.status = 'active'
$$;

-- Teams the caller (or a linked child) belongs to, manually or through a
-- live package.
CREATE OR REPLACE FUNCTION my_team_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tm.team_id
  FROM team_memberships tm
  WHERE tm.profile_id IN (SELECT my_athlete_profile_ids())
$$;

-- Programs assigned to the caller or a linked child — the same three paths
-- listAssignedPrograms / athlete_program_cards use.
CREATE OR REPLACE FUNCTION my_visible_program_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pa.program_id
  FROM program_athletes pa
  WHERE pa.profile_id IN (SELECT my_athlete_profile_ids())
  UNION
  SELECT pt.program_id
  FROM program_teams pt
  WHERE pt.team_id IN (SELECT my_team_ids())
  UNION
  SELECT package_program_ids(a.id)
  FROM my_athlete_profile_ids() AS a(id)
$$;

CREATE OR REPLACE FUNCTION my_visible_session_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id
  FROM sessions s
  WHERE s.program_id IN (SELECT my_visible_program_ids())
$$;

CREATE OR REPLACE FUNCTION my_visible_block_exercise_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT be.id
  FROM block_exercises be
  JOIN blocks b ON b.id = be.block_id
  WHERE b.session_id IN (SELECT my_visible_session_ids())
$$;

-- Exercises used by visible placements: the placement's own exercise, its
-- per-set variants, and its sequence steps' picks.
CREATE OR REPLACE FUNCTION my_visible_exercise_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH vbe AS (SELECT my_visible_block_exercise_ids() AS id)
  SELECT be.exercise_id
  FROM block_exercises be
  WHERE be.id IN (SELECT id FROM vbe) AND be.exercise_id IS NOT NULL
  UNION
  SELECT v.exercise_id
  FROM block_exercise_set_variants v
  WHERE v.block_exercise_id IN (SELECT id FROM vbe)
  UNION
  SELECT p.exercise_id
  FROM block_exercise_sequence_picks p
  JOIN block_exercise_sequence_steps st ON st.id = p.step_id
  WHERE st.block_exercise_id IN (SELECT id FROM vbe)
$$;

-- Styles used by visible placements (placement and per-set) plus the
-- default style of each visible exercise.
CREATE OR REPLACE FUNCTION my_visible_style_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH vbe AS (SELECT my_visible_block_exercise_ids() AS id)
  SELECT be.style_id
  FROM block_exercises be
  WHERE be.id IN (SELECT id FROM vbe) AND be.style_id IS NOT NULL
  UNION
  SELECT ss.style_id
  FROM block_exercise_set_styles ss
  WHERE ss.block_exercise_id IN (SELECT id FROM vbe)
    AND ss.style_id IS NOT NULL
  UNION
  SELECT e.default_style_id
  FROM exercises e
  WHERE e.id IN (SELECT my_visible_exercise_ids())
    AND e.default_style_id IS NOT NULL
$$;

-- Check-in forms on visible programs, plus any form the caller (or a linked
-- child) has already answered — so past responses stay readable after a
-- program changes its form.
CREATE OR REPLACE FUNCTION my_visible_form_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.form_id
  FROM programs p
  WHERE p.id IN (SELECT my_visible_program_ids()) AND p.form_id IS NOT NULL
  UNION
  SELECT r.form_id
  FROM form_responses r
  WHERE r.athlete_profile_id IN (SELECT my_athlete_profile_ids())
$$;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'my_athlete_profile_ids', 'my_team_ids', 'my_visible_program_ids',
    'my_visible_session_ids', 'my_visible_block_exercise_ids',
    'my_visible_exercise_ids', 'my_visible_style_ids', 'my_visible_form_ids'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %I() FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I() TO authenticated', fn);
  END LOOP;
END
$$;

-- ── Athlete data: own, linked children's, or coach ───────────

DROP POLICY "session_completions_select_all" ON session_completions;
CREATE POLICY "session_completions_select_visible"
  ON session_completions FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR athlete_profile_id IN (SELECT my_athlete_profile_ids())
  );

DROP POLICY "athlete_measurement_logs_select_all" ON athlete_measurement_logs;
CREATE POLICY "athlete_measurement_logs_select_visible"
  ON athlete_measurement_logs FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR athlete_profile_id IN (SELECT my_athlete_profile_ids())
  );

DROP POLICY "form_responses_select_all" ON form_responses;
CREATE POLICY "form_responses_select_visible"
  ON form_responses FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR athlete_profile_id IN (SELECT my_athlete_profile_ids())
  );

DROP POLICY "program_athletes_select_all" ON program_athletes;
CREATE POLICY "program_athletes_select_visible"
  ON program_athletes FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR profile_id IN (SELECT my_athlete_profile_ids())
  );

DROP POLICY "team_members_select_all" ON team_members;
CREATE POLICY "team_members_select_visible"
  ON team_members FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR profile_id IN (SELECT my_athlete_profile_ids())
  );

DROP POLICY "teams_select_all" ON teams;
CREATE POLICY "teams_select_visible"
  ON teams FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR id IN (SELECT my_team_ids()));

DROP POLICY "program_teams_select_all" ON program_teams;
CREATE POLICY "program_teams_select_visible"
  ON program_teams FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR team_id IN (SELECT my_team_ids()));

-- team_memberships runs as its owner, so team_members' policy doesn't reach
-- through it — and it showed every manual membership to everyone. Same
-- rule for both sources now. (Columns unchanged.)
CREATE OR REPLACE VIEW team_memberships AS
SELECT *
FROM (
  SELECT
    tm.team_id,
    tm.profile_id,
    tm.created_at AS joined_at,
    'manual'::text AS source,
    NULL::uuid AS package_id,
    NULL::text AS package_name
  FROM team_members tm
  UNION ALL
  SELECT
    pt.team_id,
    pu.athlete_profile_id,
    COALESCE(pu.starts_at, pu.paid_at, pu.created_at),
    'package'::text,
    p.id,
    p.name
  FROM package_purchases pu
  JOIN package_teams pt ON pt.package_id = pu.package_id
  JOIN packages p ON p.id = pu.package_id
  WHERE purchase_is_live(pu.status, pu.access_until, pu.starts_at)
) m
WHERE is_coach()
   OR m.profile_id = get_auth_profile_id()
   OR EXISTS (
     SELECT 1 FROM parent_player_links l
     WHERE l.player_profile_id = m.profile_id
       AND l.parent_profile_id = get_auth_profile_id()
       AND l.status = 'active'
   );

-- ── Program content: assigned programs, or coach ─────────────

DROP POLICY "programs_select_all" ON programs;
CREATE POLICY "programs_select_visible"
  ON programs FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR id IN (SELECT my_visible_program_ids()));

DROP POLICY "sessions_select_all" ON sessions;
CREATE POLICY "sessions_select_visible"
  ON sessions FOR SELECT TO authenticated
  USING (
    (SELECT is_coach()) OR program_id IN (SELECT my_visible_program_ids())
  );

DROP POLICY "blocks_select_all" ON blocks;
CREATE POLICY "blocks_select_visible"
  ON blocks FOR SELECT TO authenticated
  USING (
    (SELECT is_coach()) OR session_id IN (SELECT my_visible_session_ids())
  );

DROP POLICY "block_exercises_select_all" ON block_exercises;
CREATE POLICY "block_exercises_select_visible"
  ON block_exercises FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR id IN (SELECT my_visible_block_exercise_ids())
  );

DROP POLICY "block_exercise_measurements_select_all" ON block_exercise_measurements;
CREATE POLICY "block_exercise_measurements_select_visible"
  ON block_exercise_measurements FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR block_exercise_id IN (SELECT my_visible_block_exercise_ids())
  );

DROP POLICY "block_exercise_set_variants_select_all" ON block_exercise_set_variants;
CREATE POLICY "block_exercise_set_variants_select_visible"
  ON block_exercise_set_variants FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR block_exercise_id IN (SELECT my_visible_block_exercise_ids())
  );

DROP POLICY "block_exercise_set_styles_select_all" ON block_exercise_set_styles;
CREATE POLICY "block_exercise_set_styles_select_visible"
  ON block_exercise_set_styles FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR block_exercise_id IN (SELECT my_visible_block_exercise_ids())
  );

DROP POLICY "block_exercise_sequence_steps_select_all" ON block_exercise_sequence_steps;
CREATE POLICY "block_exercise_sequence_steps_select_visible"
  ON block_exercise_sequence_steps FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR block_exercise_id IN (SELECT my_visible_block_exercise_ids())
  );

DROP POLICY "block_exercise_sequence_picks_select_all" ON block_exercise_sequence_picks;
CREATE POLICY "block_exercise_sequence_picks_select_visible"
  ON block_exercise_sequence_picks FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR step_id IN (
      SELECT st.id
      FROM block_exercise_sequence_steps st
      WHERE st.block_exercise_id IN (SELECT my_visible_block_exercise_ids())
    )
  );

DROP POLICY "exercises_select_all" ON exercises;
CREATE POLICY "exercises_select_visible"
  ON exercises FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR id IN (SELECT my_visible_exercise_ids()));

DROP POLICY "exercise_photos_select_all" ON exercise_photos;
CREATE POLICY "exercise_photos_select_visible"
  ON exercise_photos FOR SELECT TO authenticated
  USING (
    (SELECT is_coach()) OR exercise_id IN (SELECT my_visible_exercise_ids())
  );

DROP POLICY "exercise_styles_select_all" ON exercise_styles;
CREATE POLICY "exercise_styles_select_visible"
  ON exercise_styles FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR id IN (SELECT my_visible_style_ids()));

DROP POLICY "forms_select_all" ON forms;
CREATE POLICY "forms_select_visible"
  ON forms FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR id IN (SELECT my_visible_form_ids()));

DROP POLICY "form_questions_select_all" ON form_questions;
CREATE POLICY "form_questions_select_visible"
  ON form_questions FOR SELECT TO authenticated
  USING ((SELECT is_coach()) OR form_id IN (SELECT my_visible_form_ids()));

DROP POLICY "form_question_options_select_all" ON form_question_options;
CREATE POLICY "form_question_options_select_visible"
  ON form_question_options FOR SELECT TO authenticated
  USING (
    (SELECT is_coach())
    OR question_id IN (
      SELECT q.id
      FROM form_questions q
      WHERE q.form_id IN (SELECT my_visible_form_ids())
    )
  );

-- ── Coach-only libraries ─────────────────────────────────────

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'program_sources',
    'session_templates',
    'block_templates',
    'block_template_exercises',
    'block_template_exercise_measurements',
    'block_template_exercise_sequence_steps',
    'block_template_exercise_sequence_picks',
    'sequences',
    'sequence_steps',
    'sequence_step_picks',
    'sequence_measurements'
  ] LOOP
    EXECUTE format('DROP POLICY %I ON %I', t || '_select_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR SELECT TO authenticated USING ((SELECT is_coach()))',
      t || '_select_coaches', t
    );
  END LOOP;
END
$$;
