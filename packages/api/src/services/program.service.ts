import type {
  BlockExerciseMeasurementRow,
  BlockExerciseRow,
  BlockRow,
  ExercisePhotoRow,
  ExerciseRow,
  ExerciseStyleRow,
  ProgramRow,
  SessionRow,
} from "@hooper/db";
import { getClient } from "../client";

// Mirrors apps/web/src/services/programShaping.ts's BLOCK_EXERCISE_SELECT /
// SESSION_SELECT — that file isn't importable from mobile (it lives in the
// Next app), so the nested-select shape is duplicated here. Lighter than the
// web version: no exercise_category_links/exercise_unit_types/defaultStyle/
// variants list, since the session player doesn't browse the library, just
// needs the exercise itself, its planned measurements, its resolved style,
// and its per-set variant/style overrides.
//
// Sequences (exercise_id null) bring their steps, each with its sparse
// per-set picks resolved to full exercises (media included) — shaped into
// `sequence`. `exercise` still carries a stand-in named after the sequence
// (see sequenceAsExercise) so exercise-only code paths keep working.
const BLOCK_EXERCISE_SELECT =
  "*, exercise:exercises(*, exercise_photos(*)), block_exercise_measurements(*), style:exercise_styles(*), block_exercise_set_variants(set_index, exercise:exercises(*, exercise_photos(*))), block_exercise_set_styles(set_index, style:exercise_styles(*)), sequence_steps:block_exercise_sequence_steps(id, position, label, picks:block_exercise_sequence_picks(set_index, exercise:exercises(*, exercise_photos(*))))";
const BLOCK_SELECT = `*, block_exercises(${BLOCK_EXERCISE_SELECT})`;
const SESSION_SELECT = `*, blocks(${BLOCK_SELECT})`;

/** An exercise as the session player sees it — its captioned photos
 * (up to 5, sorted by position) ride along for the media viewer. */
export type AthleteExercise = ExerciseRow & { photos: ExercisePhotoRow[] };

/** One step of a placed sequence. `picks` is sparse, keyed by set_index:
 * set 0 defines the step and a later set carries the latest earlier pick
 * forward until it has its own (see resolveStepPick in @hooper/shared). A
 * null pick is one whose exercise is gone (deleted, or hidden by RLS) — it
 * still ends the carry-forward, so that set shows the step as empty rather
 * than silently repeating an earlier set's exercise. */
export type AthleteSequenceStep = {
  id: string;
  position: number;
  label: string;
  picks: Record<number, AthleteExercise | null>;
};

export type AthleteSequence = {
  name: string;
  description: string | null;
  /** In position order. */
  steps: AthleteSequenceStep[];
};

export type AthleteBlockExercise = BlockExerciseRow & {
  /** For a sequence, a stand-in named after it (see sequenceAsExercise). */
  exercise: AthleteExercise;
  /** Set iff this placement is a sequence (exercise_id null). */
  sequence: AthleteSequence | null;
  measurements: BlockExerciseMeasurementRow[];
  style: ExerciseStyleRow | null;
  /** Sparse, keyed by set_index — only sets whose exercise differs from
   * exercise_id have an entry. */
  setVariants: Record<number, AthleteExercise>;
  /** Sparse, keyed by set_index — a null entry means that set explicitly
   * has no style; a missing key means it inherits `style`. */
  setStyles: Record<number, ExerciseStyleRow | null>;
};
export type AthleteBlock = BlockRow & { exercises: AthleteBlockExercise[] };
export type AthleteSessionDetail = SessionRow & { blocks: AthleteBlock[] };

type RawExercise = ExerciseRow & { exercise_photos: ExercisePhotoRow[] };
type RawSequenceStep = {
  id: string;
  position: number;
  label: string;
  picks: { set_index: number; exercise: RawExercise | null }[];
};
type RawBlockExercise = BlockExerciseRow & {
  exercise: RawExercise | null;
  sequence_steps: RawSequenceStep[] | null;
  block_exercise_measurements: BlockExerciseMeasurementRow[];
  style: ExerciseStyleRow | null;
  block_exercise_set_variants: { set_index: number; exercise: RawExercise }[];
  block_exercise_set_styles: {
    set_index: number;
    style: ExerciseStyleRow | null;
  }[];
};
type RawBlock = BlockRow & { block_exercises: RawBlockExercise[] };
type RawSession = SessionRow & { blocks: RawBlock[] };

function shapeExercise({
  exercise_photos,
  ...exercise
}: RawExercise): AthleteExercise {
  return {
    ...exercise,
    photos: [...(exercise_photos ?? [])].sort(
      (a, b) => a.position - b.position,
    ),
  };
}

/** Stands in for a sequence wherever code expects a single exercise: named
 * after the sequence, with set 1's steps ("Crossover → Skip pass → …") as
 * its description. Its id is the placement's own, so it never matches a
 * library exercise; logs for it record a null exercise_id (see
 * isSequencePlacement). */
function sequenceAsExercise(be: RawBlockExercise): AthleteExercise {
  const chain = [...(be.sequence_steps ?? [])]
    .sort((a, b) => a.position - b.position)
    .map(
      (step) =>
        step.picks.find((p) => p.set_index === 0)?.exercise?.name ?? step.label,
    )
    .join(" → ");
  return {
    id: be.id,
    name: be.sequence_name ?? "Sequence",
    description: chain || null,
    video_url: null,
    video_source: null,
    video_orientation: null,
    video_thumbnail_url: null,
    parent_id: null,
    default_style_id: null,
    created_by: "",
    created_at: be.created_at,
    updated_at: be.updated_at,
    photos: [],
  };
}

/** Stands in for a single-exercise placement whose exercise didn't come
 * back (deleted, or hidden by RLS). Keeps the placement's real exercise_id
 * so logs still reference it. */
function unavailableExercise(be: RawBlockExercise): AthleteExercise {
  return {
    ...sequenceAsExercise(be),
    id: be.exercise_id!,
    name: "Exercise unavailable",
    description: null,
  };
}

function shapeSequence(be: RawBlockExercise): AthleteSequence {
  return {
    name: be.sequence_name ?? "Sequence",
    description: be.sequence_description,
    steps: [...(be.sequence_steps ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(({ picks, ...step }) => ({
        ...step,
        picks: Object.fromEntries(
          picks.map((p) => [
            p.set_index,
            p.exercise ? shapeExercise(p.exercise) : null,
          ]),
        ),
      })),
  };
}

/** Whether a placement is a sequence rather than a single exercise. */
export function isSequencePlacement(
  blockExercise: Pick<BlockExerciseRow, "exercise_id">,
): boolean {
  return blockExercise.exercise_id === null;
}

function shapeSession(raw: RawSession): AthleteSessionDetail {
  const { blocks, ...session } = raw;
  return {
    ...session,
    blocks: [...blocks]
      .sort((a, b) => a.position - b.position)
      .map(({ block_exercises, ...block }) => ({
        ...block,
        exercises: [...block_exercises]
          .sort((a, b) => a.position - b.position)
          .map((raw) => {
            const {
              exercise,
              block_exercise_measurements,
              block_exercise_set_variants,
              block_exercise_set_styles,
              sequence_steps: _steps,
              ...blockExercise
            } = raw;
            return {
              ...blockExercise,
              exercise: exercise
                ? shapeExercise(exercise)
                : isSequencePlacement(raw)
                  ? sequenceAsExercise(raw)
                  : unavailableExercise(raw),
              sequence: isSequencePlacement(raw) ? shapeSequence(raw) : null,
              measurements: [...block_exercise_measurements].sort(
                (a, b) => a.position - b.position || a.set_index - b.set_index,
              ),
              setVariants: Object.fromEntries(
                block_exercise_set_variants.map((v) => [
                  v.set_index,
                  shapeExercise(v.exercise),
                ]),
              ),
              setStyles: Object.fromEntries(
                block_exercise_set_styles.map((s) => [s.set_index, s.style]),
              ),
            };
          }),
      })),
  };
}

export type AthleteProgramCard = {
  program: ProgramRow;
  totalSessions: number;
  completedSessions: number;
  currentWeek: number;
  lastSessionDurationSeconds: number | null;
  nextSessionId: string | null;
  nextSessionName: string | null;
  /** Count of sessions with an in-progress completion for this athlete —
   * can be >1 if they started one session, left without finishing it, then
   * started a different one. */
  activeSessionCount: number;
};

export type AthleteSessionListItem = {
  id: string;
  weekNumber: number;
  position: number;
  name: string;
  blockCount: number;
  done: boolean;
  current: boolean;
  active: boolean;
  /** When `active`, the timestamp the in-progress attempt was started. */
  activeStartedAt: string | null;
  durationSeconds: number | null;
};

/** program_athletes ∪ (program_teams via the athlete's team_memberships —
 * manual adds plus teams in a package they've bought) ∪ programs in a
 * package the athlete has bought — there is no single
 * "assignment" row, access can come from any path (or several at once), so
 * this is a union of ids, not a join. Purchased access comes from the
 * package_program_ids() RPC, which only answers for the caller or their
 * linked child and drops cancelled/expired purchases at read time. */
async function assignedProgramIds(athleteProfileId: string): Promise<string[]> {
  const client = getClient();
  const [direct, teams, purchased] = await Promise.all([
    client
      .from("program_athletes")
      .select("program_id")
      .eq("profile_id", athleteProfileId),
    client
      .from("team_memberships")
      .select("team_id")
      .eq("profile_id", athleteProfileId),
    client.rpc("package_program_ids", {
      p_athlete_profile_id: athleteProfileId,
    }),
  ]);
  if (direct.error) throw new Error(direct.error.message);
  if (teams.error) throw new Error(teams.error.message);
  if (purchased.error) throw new Error(purchased.error.message);

  const ids = new Set((direct.data ?? []).map((r) => r.program_id));
  for (const id of purchased.data ?? []) ids.add(id);

  const teamIds = [...new Set((teams.data ?? []).map((r) => r.team_id))];
  if (teamIds.length > 0) {
    const { data: viaTeams, error } = await client
      .from("program_teams")
      .select("program_id")
      .in("team_id", teamIds);
    if (error) throw new Error(error.message);
    for (const row of viaTeams ?? []) ids.add(row.program_id);
  }

  return [...ids];
}

async function buildProgramCard(
  program: ProgramRow,
  athleteProfileId: string,
): Promise<AthleteProgramCard> {
  const client = getClient();
  const { data: sessions, error: sessionsError } = await client
    .from("sessions")
    .select("id, week_number, position, name")
    .eq("program_id", program.id)
    .order("week_number")
    .order("position");
  if (sessionsError) throw new Error(sessionsError.message);

  if (!sessions || sessions.length === 0) {
    return {
      program,
      totalSessions: 0,
      completedSessions: 0,
      currentWeek: 1,
      lastSessionDurationSeconds: null,
      nextSessionId: null,
      nextSessionName: null,
      activeSessionCount: 0,
    };
  }

  const sessionIds = sessions.map((s) => s.id);

  const [
    { data: completions, error: completionsError },
    { data: activeRows, error: activeError },
  ] = await Promise.all([
    client
      .from("session_completions")
      .select("session_id, active_duration_seconds, completed_at")
      .eq("athlete_profile_id", athleteProfileId)
      .eq("status", "completed")
      .in("session_id", sessionIds)
      .order("completed_at", { ascending: false }),
    client
      .from("session_completions")
      .select("session_id")
      .eq("athlete_profile_id", athleteProfileId)
      .eq("status", "in_progress")
      .in("session_id", sessionIds),
  ]);
  if (completionsError) throw new Error(completionsError.message);
  if (activeError) throw new Error(activeError.message);

  const completedIds = new Set((completions ?? []).map((c) => c.session_id));
  const nextSession = sessions.find((s) => !completedIds.has(s.id)) ?? null;

  return {
    program,
    totalSessions: sessions.length,
    completedSessions: completedIds.size,
    currentWeek:
      nextSession?.week_number ?? sessions[sessions.length - 1].week_number,
    lastSessionDurationSeconds:
      completions?.[0]?.active_duration_seconds ?? null,
    nextSessionId: nextSession?.id ?? null,
    nextSessionName: nextSession?.name ?? null,
    activeSessionCount: activeRows?.length ?? 0,
  };
}

export async function getProgram(programId: string): Promise<ProgramRow> {
  const client = getClient();
  const { data, error } = await client
    .from("programs")
    .select("*")
    .eq("id", programId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** PostgREST / Postgres codes for "no such function" — the RPC's migration
 * hasn't been applied to this database yet. */
function isMissingFunction(error: { code?: string }): boolean {
  return error.code === "PGRST202" || error.code === "42883";
}

/** Programs assigned to the athlete (directly, via a team, or via a purchased
 * package), each annotated with completion progress computed from
 * session_completions — there is no stored "progress" anywhere, it's derived
 * at read time.
 *
 * One round trip via the athlete_program_cards() RPC (security invoker, so
 * the same RLS applies). Falls back to building the cards client-side when
 * the RPC isn't deployed yet — that fallback can go once every environment
 * has migration 20261202000000_athlete_program_cards. */
export async function listAssignedPrograms(
  athleteProfileId: string,
): Promise<AthleteProgramCard[]> {
  const client = getClient();
  const { data, error } = await client.rpc("athlete_program_cards", {
    p_athlete_profile_id: athleteProfileId,
  });
  if (!error) return (data ?? []) as AthleteProgramCard[];
  if (!isMissingFunction(error)) throw new Error(error.message);
  return listAssignedProgramsClientSide(athleteProfileId);
}

/** listAssignedPrograms without the RPC — about five sequential round trips. */
async function listAssignedProgramsClientSide(
  athleteProfileId: string,
): Promise<AthleteProgramCard[]> {
  const client = getClient();
  const programIds = await assignedProgramIds(athleteProfileId);
  if (programIds.length === 0) return [];

  const { data: programs, error } = await client
    .from("programs")
    .select("*")
    .in("id", programIds)
    .eq("status", "active")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);

  return Promise.all(
    (programs ?? []).map((program) =>
      buildProgramCard(program, athleteProfileId),
    ),
  );
}

/** A program's full session list (every week), each flagged done/current for
 * the ProgramDetail screen. "current" is normally the first not-yet-completed
 * session in (week_number, position) order — the same rule buildProgramCard
 * uses for nextSessionId, just applied across the whole list instead of
 * stopping at the first match. Any session the athlete has actually started
 * ("active", status "in_progress") is flagged regardless of position — there
 * can be more than one (e.g. they started a session, left, then started a
 * different one) — and the most recently started of those, if any, takes
 * over "current" instead of the positional pick. */
export async function listProgramSessions(
  programId: string,
  athleteProfileId: string,
): Promise<AthleteSessionListItem[]> {
  const client = getClient();
  const { data: sessions, error: sessionsError } = await client
    .from("sessions")
    .select("id, week_number, position, name, blocks(id)")
    .eq("program_id", programId)
    .order("week_number")
    .order("position");
  if (sessionsError) throw new Error(sessionsError.message);
  if (!sessions || sessions.length === 0) return [];

  const sessionIds = sessions.map((s) => s.id);

  const [
    { data: completions, error: completionsError },
    { data: activeRows, error: activeError },
  ] = await Promise.all([
    client
      .from("session_completions")
      .select("session_id, active_duration_seconds")
      .eq("athlete_profile_id", athleteProfileId)
      .eq("status", "completed")
      .in("session_id", sessionIds),
    client
      .from("session_completions")
      .select("session_id, started_at")
      .eq("athlete_profile_id", athleteProfileId)
      .eq("status", "in_progress")
      .in("session_id", sessionIds)
      .order("started_at", { ascending: false }),
  ]);
  if (completionsError) throw new Error(completionsError.message);
  if (activeError) throw new Error(activeError.message);

  const byId = new Map((completions ?? []).map((c) => [c.session_id, c]));
  const completedIds = new Set((completions ?? []).map((c) => c.session_id));
  // An in-progress row for a session that also has a completed row is a stale
  // or abandoned attempt (or a re-open of a finished session) — drop it so
  // the session doesn't render as active/current stacked on top of done.
  const liveActiveRows = (activeRows ?? []).filter(
    (r) => !completedIds.has(r.session_id),
  );
  const activeById = new Map(
    liveActiveRows.map((r) => [r.session_id, r.started_at]),
  );
  const primaryActiveId = liveActiveRows[0]?.session_id ?? null;
  let markedCurrent = false;
  const items: AthleteSessionListItem[] = [];
  for (const s of sessions) {
    const completion = byId.get(s.id);
    const done = !!completion;
    const active = activeById.has(s.id);
    const current = primaryActiveId
      ? s.id === primaryActiveId
      : !done && !markedCurrent;
    if (!primaryActiveId && current) markedCurrent = true;
    items.push({
      id: s.id,
      weekNumber: s.week_number,
      position: s.position,
      name: s.name,
      blockCount: Array.isArray(s.blocks) ? s.blocks.length : 0,
      done,
      current,
      active,
      activeStartedAt: activeById.get(s.id) ?? null,
      durationSeconds: completion?.active_duration_seconds ?? null,
    });
  }
  return items;
}

/** Full block/exercise tree for the session player. */
export async function getSessionDetail(
  sessionId: string,
): Promise<AthleteSessionDetail> {
  const client = getClient();
  const { data, error } = await client
    .from("sessions")
    .select(SESSION_SELECT)
    .eq("id", sessionId)
    .single();
  if (error) throw new Error(error.message);
  return shapeSession(data as unknown as RawSession);
}

/** The athlete's most recently started, not-yet-finished session — what the
 * home screen offers as "Finish your session". */
export type ResumableSession = {
  completionId: string;
  sessionId: string;
  sessionName: string;
  weekNumber: number;
  /** 0-based position within its week. */
  position: number;
  programId: string;
  programName: string;
  startedAt: string;
  doneSets: number;
  totalSets: number;
};

// Only as many in-progress candidates as could plausibly be stale (an
// in_progress row left behind by a session that was later completed) before
// the real one turns up.
const RESUME_CANDIDATES = 5;

type ResumeCandidateSession = {
  id: string;
  name: string;
  week_number: number;
  position: number;
  program_id: string;
  programs: { name: string } | null;
  blocks: {
    block_exercises: {
      id: string;
      sets: number;
      block_exercise_measurements: { position: number; set_index: number }[];
    }[];
  }[];
};

/** Done-set count with the same rule the session player uses on reload
 * (buildExerciseSets in apps/mobile's useSessionPlayer): a set is done only
 * when every planned measurement position for it has a completed log — so
 * the home card's "x of y sets" matches the in-player progress bar. */
function countSets(
  session: ResumeCandidateSession,
  completedKeys: Set<string>,
): { doneSets: number; totalSets: number } {
  let doneSets = 0;
  let totalSets = 0;
  for (const block of session.blocks) {
    for (const be of block.block_exercises) {
      totalSets += be.sets;
      for (let setIndex = 0; setIndex < be.sets; setIndex++) {
        const positions = be.block_exercise_measurements.filter(
          (m) => m.set_index === setIndex,
        );
        if (
          positions.length > 0 &&
          positions.every((m) =>
            completedKeys.has(`${be.id}:${setIndex}:${m.position}`),
          )
        )
          doneSets++;
      }
    }
  }
  return { doneSets, totalSets };
}

/** The most recently started in-progress session across `programIds` (the
 * programs the athlete can currently see — assigned and active), with its
 * set progress. Two round trips: the candidate attempts with their session
 * trees, then (in parallel) the stale-attempt check and the completed logs.
 * Null when there's nothing to resume. */
export async function getResumableSession(
  athleteProfileId: string,
  programIds: string[],
): Promise<ResumableSession | null> {
  if (programIds.length === 0) return null;
  const candidates = await fetchResumeCandidates(athleteProfileId, programIds);
  return resolveResume(athleteProfileId, candidates);
}

type ResumeCandidate = {
  id: string;
  session_id: string;
  started_at: string;
  sessions: ResumeCandidateSession;
};

// Without a program filter, attempts in programs the athlete no longer sees
// can take candidate slots, so leave room for them before the caller filters.
const RESUME_CANDIDATES_UNSCOPED = 10;

/** In-progress attempts, newest first, with their session trees. Scoped to
 * `programIds` server-side when given; otherwise the caller filters. */
async function fetchResumeCandidates(
  athleteProfileId: string,
  programIds?: string[],
): Promise<ResumeCandidate[]> {
  const client = getClient();
  let query = client
    .from("session_completions")
    .select(
      "id, session_id, started_at, sessions!inner(id, name, week_number, position, program_id, programs(name), blocks(block_exercises(id, sets, block_exercise_measurements(position, set_index))))",
    )
    .eq("athlete_profile_id", athleteProfileId)
    .eq("status", "in_progress");
  if (programIds) query = query.in("sessions.program_id", programIds);
  const { data, error } = await query
    .order("started_at", { ascending: false })
    .limit(programIds ? RESUME_CANDIDATES : RESUME_CANDIDATES_UNSCOPED);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ResumeCandidate[];
}

/** The newest candidate that isn't a stale attempt, with its set progress. */
async function resolveResume(
  athleteProfileId: string,
  candidates: ResumeCandidate[],
): Promise<ResumableSession | null> {
  if (candidates.length === 0) return null;
  const client = getClient();
  const [
    { data: completedRows, error: completedError },
    { data: logs, error: logsError },
  ] = await Promise.all([
    client
      .from("session_completions")
      .select("session_id")
      .eq("athlete_profile_id", athleteProfileId)
      .eq("status", "completed")
      .in(
        "session_id",
        candidates.map((c) => c.session_id),
      ),
    client
      .from("athlete_measurement_logs")
      .select("session_completion_id, block_exercise_id, set_index, position")
      .eq("status", "completed")
      .in(
        "session_completion_id",
        candidates.map((c) => c.id),
      ),
  ]);
  if (completedError) throw new Error(completedError.message);
  if (logsError) throw new Error(logsError.message);

  // Same stale-attempt rule as listProgramSessions: an in_progress row for a
  // session that also has a completed row isn't something to resume.
  const completedSessionIds = new Set(
    (completedRows ?? []).map((r) => r.session_id),
  );
  const pick = candidates.find((c) => !completedSessionIds.has(c.session_id));
  if (!pick) return null;

  const session = pick.sessions;
  const completedKeys = new Set(
    (logs ?? [])
      .filter((l) => l.session_completion_id === pick.id)
      .map((l) => `${l.block_exercise_id}:${l.set_index}:${l.position}`),
  );
  return {
    completionId: pick.id,
    sessionId: session.id,
    sessionName: session.name,
    weekNumber: session.week_number,
    position: session.position,
    programId: session.program_id,
    programName: session.programs?.name ?? "",
    startedAt: pick.started_at,
    ...countSets(session, completedKeys),
  };
}

/** Everything the athlete home screen shows: the program cards and the
 * "Finish your session" candidate. The cards and the resume candidates are
 * fetched in parallel (the candidates are filtered to the card programs
 * afterwards rather than waiting on them), so this is two round trips with
 * the athlete_program_cards RPC deployed. The resume card is optional UI — a
 * failed lookup yields null rather than failing the cards. */
export type AthleteHome = {
  cards: AthleteProgramCard[];
  resume: ResumableSession | null;
};

export async function getAthleteHome(
  athleteProfileId: string,
): Promise<AthleteHome> {
  const [cards, candidates] = await Promise.all([
    listAssignedPrograms(athleteProfileId),
    fetchResumeCandidates(athleteProfileId).catch(() => null),
  ]);
  if (!candidates) return { cards, resume: null };
  const visible = new Set(cards.map((c) => c.program.id));
  try {
    let resume = await resolveResume(
      athleteProfileId,
      candidates.filter((c) => visible.has(c.sessions.program_id)),
    );
    // A full unscoped page can be all leftovers (hidden programs, stale
    // attempts) crowding out a live one — retry scoped to what's visible.
    if (!resume && candidates.length >= RESUME_CANDIDATES_UNSCOPED)
      resume = await getResumableSession(athleteProfileId, [...visible]);
    return { cards, resume };
  } catch {
    return { cards, resume: null };
  }
}
