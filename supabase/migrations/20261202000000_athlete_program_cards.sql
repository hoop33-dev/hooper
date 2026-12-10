-- athlete_program_cards: the mobile home screen's program cards in a single
-- round trip.
--
-- The client used to build these itself (listAssignedPrograms in
-- packages/api/src/services/program.service.ts): assigned program ids (direct,
-- via teams, via purchased packages) → programs → each program's sessions →
-- each program's completions — about five sequential round trips before the
-- dashboard could render. This does the same work in one query and returns
-- the exact AthleteProgramCard shape the client already uses.
--
-- SECURITY INVOKER on purpose: it reads through the caller's RLS exactly like
-- the client queries it replaces, so it can't show anyone more than they
-- could already select themselves.
--
-- Semantics mirror buildProgramCard:
--   totalSessions         every session in the program
--   completedSessions     distinct sessions with a completed attempt
--   nextSessionId/Name    first session in (week_number, position) order
--                         without a completed attempt
--   currentWeek           that session's week, else the last session's week,
--                         else 1 (no sessions)
--   lastSessionDuration   active_duration_seconds of the most recent completion
--   activeSessionCount    in_progress attempts in the program
-- Programs are active only, most recently updated first.

CREATE OR REPLACE FUNCTION athlete_program_cards(p_athlete_profile_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH assigned AS (
    SELECT pa.program_id
    FROM program_athletes pa
    WHERE pa.profile_id = p_athlete_profile_id
    UNION
    SELECT pt.program_id
    FROM team_memberships tm
    JOIN program_teams pt ON pt.team_id = tm.team_id
    WHERE tm.profile_id = p_athlete_profile_id
    UNION
    SELECT package_program_ids(p_athlete_profile_id)
  ),
  progs AS (
    SELECT p.*
    FROM programs p
    WHERE p.id IN (SELECT program_id FROM assigned)
      AND p.status = 'active'
  ),
  sess AS (
    SELECT s.id, s.program_id, s.week_number, s.position, s.name
    FROM sessions s
    WHERE s.program_id IN (SELECT id FROM progs)
  ),
  comp AS (
    SELECT
      sc.session_id,
      sc.status,
      sc.active_duration_seconds,
      sc.completed_at,
      s.program_id
    FROM session_completions sc
    JOIN sess s ON s.id = sc.session_id
    WHERE sc.athlete_profile_id = p_athlete_profile_id
      AND sc.status IN ('completed', 'in_progress')
  ),
  cards AS (
    SELECT
      p.updated_at,
      jsonb_build_object(
        'program', to_jsonb(p),
        'totalSessions',
          (SELECT count(*) FROM sess s WHERE s.program_id = p.id),
        'completedSessions',
          (SELECT count(DISTINCT c.session_id) FROM comp c
           WHERE c.program_id = p.id AND c.status = 'completed'),
        'currentWeek', COALESCE(nxt.week_number, lst.week_number, 1),
        'lastSessionDurationSeconds',
          (SELECT c.active_duration_seconds FROM comp c
           WHERE c.program_id = p.id AND c.status = 'completed'
           ORDER BY c.completed_at DESC
           LIMIT 1),
        'nextSessionId', nxt.id,
        'nextSessionName', nxt.name,
        'activeSessionCount',
          (SELECT count(*) FROM comp c
           WHERE c.program_id = p.id AND c.status = 'in_progress')
      ) AS card
    FROM progs p
    LEFT JOIN LATERAL (
      SELECT s.id, s.name, s.week_number
      FROM sess s
      WHERE s.program_id = p.id
        AND NOT EXISTS (
          SELECT 1 FROM comp c
          WHERE c.session_id = s.id AND c.status = 'completed'
        )
      ORDER BY s.week_number, s.position
      LIMIT 1
    ) nxt ON true
    LEFT JOIN LATERAL (
      SELECT s.week_number
      FROM sess s
      WHERE s.program_id = p.id
      ORDER BY s.week_number DESC, s.position DESC
      LIMIT 1
    ) lst ON true
  )
  SELECT COALESCE(jsonb_agg(card ORDER BY updated_at DESC), '[]'::jsonb)
  FROM cards
$$;

REVOKE ALL ON FUNCTION athlete_program_cards(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION athlete_program_cards(uuid) TO authenticated;
