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
} from "@/src/services/program.service";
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
