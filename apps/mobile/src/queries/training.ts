import { queryClient } from "@/src/lib/queryClient";
import {
  getLastFormResponse,
  getProgramForm,
} from "@/src/services/formResponse.service";
import { buildPrefillMap } from "@/src/services/measurementLog.service";
import {
  getAthleteHome,
  getProgram,
  getSessionDetail,
  listProgramSessions,
  type AthleteHome,
  type AthleteSessionListItem,
} from "@/src/services/program.service";
import { countCompletedAttempts } from "@/src/services/sessionCompletion.service";
import type { ProgramRow, SessionCompletionRow } from "@hooper/db";
import { queryOptions } from "@tanstack/react-query";

// Session trees and check-in forms only change when a coach edits them, so
// moving back and forth between preview, check-in and player reuses them
// rather than re-downloading on every screen.
const CONTENT_STALE_MS = 5 * 60_000;

/** Home screen: program cards + the "Finish your session" candidate.
 * Persisted, so a cold start renders the last-known cards immediately. */
export function athleteHomeQuery(profileId: string) {
  return queryOptions({
    queryKey: ["athleteHome", profileId] as const,
    queryFn: () => getAthleteHome(profileId),
    meta: { persist: true },
  });
}

/** The program row and when it was fetched, from whichever cached home
 * screen carries it (the cards include the full row). */
function programFromHome(
  programId: string,
): { program: ProgramRow; updatedAt: number } | undefined {
  const homes = queryClient.getQueriesData<AthleteHome>({
    queryKey: ["athleteHome"],
  });
  for (const [key, home] of homes) {
    const card = home?.cards.find((c) => c.program.id === programId);
    if (card)
      return {
        program: card.program,
        updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt ?? 0,
      };
  }
  return undefined;
}

/** A program row — seeded from the home cards, so the program screen has its
 * header without a fetch when opened from the dashboard. */
export function programQuery(programId: string) {
  return queryOptions({
    queryKey: ["program", programId] as const,
    queryFn: () => getProgram(programId),
    initialData: () => programFromHome(programId)?.program,
    initialDataUpdatedAt: () => programFromHome(programId)?.updatedAt,
  });
}

/** A program's session list with this athlete's done/current/active flags.
 * Persisted alongside the home cards it's prefetched from. */
export function programSessionsQuery(programId: string, profileId: string) {
  return queryOptions({
    queryKey: ["programSessions", programId, profileId] as const,
    queryFn: () => listProgramSessions(programId, profileId),
    meta: { persist: true },
  });
}

/** The full block/exercise tree — shared by preview, check-in and player. */
export function sessionDetailQuery(sessionId: string) {
  return queryOptions({
    queryKey: ["sessionDetail", sessionId] as const,
    queryFn: () => getSessionDetail(sessionId),
    staleTime: CONTENT_STALE_MS,
  });
}

/** The athlete's last logged values for this session's blank fields — what
 * the player pre-fills sets with. Depends only on the athlete and the
 * session (not the attempt), so the preview warms it before the player
 * opens. Short-lived: logging sets changes it. */
export function sessionPrefillQuery(profileId: string, sessionId: string) {
  return queryOptions({
    queryKey: ["sessionPrefill", profileId, sessionId] as const,
    queryFn: async () =>
      buildPrefillMap(
        profileId,
        await queryClient.fetchQuery(sessionDetailQuery(sessionId)),
      ),
    staleTime: 2 * 60_000,
  });
}

/** The program's check-in form (null without one). Skips the form_id lookup
 * when the program row is already cached. */
export function programFormQuery(programId: string) {
  return queryOptions({
    queryKey: ["programForm", programId] as const,
    queryFn: () => {
      const program =
        queryClient.getQueryData(programQuery(programId).queryKey) ??
        programFromHome(programId)?.program;
      return getProgramForm(programId, program?.form_id);
    },
    staleTime: CONTENT_STALE_MS,
  });
}

/** The athlete's previous answers to a form, used to pre-fill the next one. */
export function lastFormResponseQuery(profileId: string, formId: string) {
  return queryOptions({
    queryKey: ["lastFormResponse", profileId, formId] as const,
    queryFn: () => getLastFormResponse(profileId, formId),
  });
}

// Caps the home-screen prefetch so an athlete with many programs on the go
// doesn't download all of them on every visit.
const PREFETCH_PROGRAMS = 3;

/** Warms what the athlete is most likely to open next from the home screen:
 * the program they're working through (the resume card's, then each active
 * program's) and its next session. Fire-and-forget — failures just mean the
 * screen fetches on open as it would have anyway. */
export function prefetchFromHome(profileId: string, home: AthleteHome): void {
  const programIds = new Set<string>();
  const sessionIds = new Set<string>();
  if (home.resume) {
    programIds.add(home.resume.programId);
    sessionIds.add(home.resume.sessionId);
  }
  for (const card of home.cards) {
    const started = card.completedSessions > 0 || card.activeSessionCount > 0;
    const finished =
      card.totalSessions > 0 && card.completedSessions >= card.totalSessions;
    if (!started || finished) continue;
    programIds.add(card.program.id);
    if (card.nextSessionId) sessionIds.add(card.nextSessionId);
  }
  for (const programId of [...programIds].slice(0, PREFETCH_PROGRAMS))
    void queryClient.prefetchQuery(programSessionsQuery(programId, profileId));
  for (const sessionId of [...sessionIds].slice(0, PREFETCH_PROGRAMS))
    void queryClient.prefetchQuery(sessionDetailQuery(sessionId));
}

// The in-progress attempt the screen before the player just fetched or
// created (start, resume, check-in submit), handed over so the player doesn't
// ask the server for it again. Single use and short-lived, so a stale row is
// never picked up later.
const HANDOFF_TTL_MS = 60_000;
const handoffs = new Map<
  string,
  { completion: SessionCompletionRow; at: number }
>();

export function handOffCompletion(completion: SessionCompletionRow): void {
  handoffs.set(completion.session_id, { completion, at: Date.now() });
}

export function takeHandedOffCompletion(
  sessionId: string,
): SessionCompletionRow | null {
  const entry = handoffs.get(sessionId);
  handoffs.delete(sessionId);
  if (!entry || Date.now() - entry.at > HANDOFF_TTL_MS) return null;
  return entry.completion;
}

export /** What the "week fills up" moment (WeekProgressMoment) shows — the week the finished session belongs to, and
 * the program's overall count, before and after this session. */
type WeekMomentData = {
  programName: string;
  weekNumber: number;
  /** The program's planned weeks, when known. */
  totalWeeks: number | null;
  sessionId: string;
  /** That week's sessions in order, as they stood before this one counted.
   * Any length — a week can hold one session or many. */
  weekSessions: { id: string; position: number; done: boolean }[];
  programTotal: number;
  programDoneBefore: number;
  programDoneAfter: number;
};

/** Whether the attempt just finished was a redo: another finished attempt
 * at the same session exists besides it. */
async function wasRedo(sessionId: string, profileId: string): Promise<boolean> {
  return (await countCompletedAttempts(sessionId, profileId)) > 1;
}

/** The finished session's program, and the week-progress moment for it —
 * null data when there's nothing to show (no sessions in its week). Run
 * once the attempt is completed: it reads the session list cached before
 * completion (to know whether this was a redo of an already-done session),
 * then fetches it fresh, which also leaves the program screen up to date for
 * the athlete landing on it next. */
export async function loadWeekMoment(
  sessionId: string,
  profileId: string,
): Promise<{ programId: string; data: WeekMomentData | null }> {
  const session = await queryClient.fetchQuery(sessionDetailQuery(sessionId));
  const programId = session.program_id;
  const list = programSessionsQuery(programId, profileId);
  const before = queryClient.getQueryData(list.queryKey);
  const [after, program, wasDone] = await Promise.all([
    queryClient.fetchQuery({ ...list, staleTime: 0 }),
    queryClient.fetchQuery(programQuery(programId)),
    // Without a cached list from before completion (resumed from home with
    // the program outside the prefetch, or the cache expired), ask the
    // server: another finished attempt besides this one means a redo.
    before
      ? (before.find((s) => s.id === sessionId)?.done ?? false)
      : wasRedo(sessionId, profileId),
  ]);

  // Just completed, whatever a racing read says.
  const doneNow = (s: AthleteSessionListItem) => s.id === sessionId || s.done;
  const week = after
    .filter((s) => s.weekNumber === session.week_number)
    .sort((a, b) => a.position - b.position);
  if (week.length === 0) return { programId, data: null };

  const programDoneAfter = after.filter(doneNow).length;
  return {
    programId,
    data: {
      programName: program.name,
      weekNumber: session.week_number,
      totalWeeks: program.weeks > 0 ? program.weeks : null,
      sessionId,
      weekSessions: week.map((s) => ({
        id: s.id,
        position: s.position,
        done: s.id === sessionId ? wasDone : s.done,
      })),
      programTotal: after.length,
      programDoneBefore: wasDone ? programDoneAfter : programDoneAfter - 1,
      programDoneAfter,
    },
  };
}
