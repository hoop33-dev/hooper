import {
  fetchPage,
  ilikeAnyFilter,
  mapPage,
  PAGE_SIZE,
  type ListParams,
  type Page,
} from "@/src/lib/pagination";
import type { Result } from "@/src/lib/result";
import { err, ok, toErrorMessage } from "@/src/lib/result";
import { createClient } from "@/src/lib/supabase/server";
import type {
  ProgramDashboardRow,
  ProgramRow,
  ProgramSummary,
  ProgramWithSessions,
  SessionRow,
} from "@hooper/db";
import { cache } from "react";
import { getExerciseCategoriesRaw } from "./exerciseCategory.service";
import { getExerciseStylesRaw } from "./exerciseStyle.service";
import {
  SESSION_SELECT,
  shapeBlocksWithExercises,
  type RawBlock,
} from "./programShaping";
import { getUnitTypesRaw } from "./unitType.service";

export type CreateProgramInput = {
  name: string;
  description?: string;
  notes?: string;
  weeks: number;
  created_by: string;
};

export type UpdateProgramInput = {
  name?: string;
  description?: string | null;
  notes?: string | null;
  weeks?: number;
  form_id?: string | null;
};

type RawSession = SessionRow & { blocks: RawBlock[] };
type EditorName = { first_name: string | null; last_name: string | null };
type RawProgram = ProgramRow & {
  sessions: RawSession[];
  updater: EditorName | null;
  creator: EditorName | null;
};

/** "First L." — short enough to sit at the end of the week-tabs row without
 * crowding it. */
function formatProfileName(
  profile: { first_name: string | null; last_name: string | null } | null,
): string | null {
  if (!profile) return null;
  const first = profile.first_name?.trim() ?? "";
  const lastInitial = profile.last_name?.trim()?.[0];
  const name = lastInitial ? `${first} ${lastInitial}.` : first;
  return name.trim() || null;
}

/** [min, max] sessions-per-week across weeks that have at least one session,
 * or null if none do. Derived from real rows rather than a stored target. */
function sessionsPerWeekRange(
  sessions: { week_number: number }[],
): [number, number] | null {
  if (sessions.length === 0) return null;
  const counts = new Map<number, number>();
  for (const { week_number } of sessions) {
    counts.set(week_number, (counts.get(week_number) ?? 0) + 1);
  }
  const values = [...counts.values()];
  return [Math.min(...values), Math.max(...values)];
}

function toProgramSummary(row: { sessions?: unknown }): ProgramSummary {
  const sessions = Array.isArray(row.sessions)
    ? (row.sessions as { week_number: number }[])
    : [];
  return {
    ...row,
    sessionCount: sessions.length,
    sessionsPerWeek: sessionsPerWeekRange(sessions),
  } as unknown as ProgramSummary;
}

export type ProgramStatusFilter = "draft" | "active" | "";

/** One page of the Programs list, newest first, optionally narrowed to
 * draft or active. Only the page's sessions are pulled for the counts. */
export async function listProgramsPage({
  page,
  q,
  status,
}: ListParams & { status: ProgramStatusFilter }): Promise<
  Result<Page<ProgramSummary>>
> {
  try {
    const supabase = await createClient();
    const result = await fetchPage(
      () => {
        let query = supabase
          .from("programs")
          .select("*, sessions(week_number)", { count: "exact" });
        if (status) query = query.eq("status", status);
        if (q) query = query.or(ilikeAnyFilter(["name", "description"], q));
        return query.order("updated_at", { ascending: false }).order("id");
      },
      page,
      PAGE_SIZE,
    );
    if (!result.ok) return err(result.error);
    return ok(mapPage(result.data, result.data.rows.map(toProgramSummary)));
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Request-scoped: several pages (dashboard, form detail, team detail) read
 * the program list alongside other data — `cache()` collapses same-render
 * duplicate calls to one query. Does not persist across navigations. */
export const listPrograms = cache(
  async (): Promise<Result<ProgramSummary[]>> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("programs")
        .select("*, sessions(week_number)")
        .order("updated_at", { ascending: false });

      if (error) return err(error.message);
      return ok((data ?? []).map(toProgramSummary));
    } catch (e) {
      return err(toErrorMessage(e));
    }
  },
);

/** Cheap dashboard read — count only, no session aggregation. */
export const countPrograms = cache(async (): Promise<Result<number>> => {
  try {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("programs")
      .select("*", { count: "exact", head: true });
    if (error) return err(error.message);
    return ok(count ?? 0);
  } catch (e) {
    return err(toErrorMessage(e));
  }
});

/** program_id -> set of directly-assigned athlete ids, scoped to the given
 * program ids. */
async function fetchDirectProgramAthletes(
  programIds: string[],
): Promise<Result<Map<string, Set<string>>>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("program_athletes")
    .select("program_id, profile_id")
    .in("program_id", programIds);
  if (error) return err(error.message);

  const byProgram = new Map<string, Set<string>>();
  for (const row of data ?? []) {
    const set = byProgram.get(row.program_id) ?? new Set<string>();
    set.add(row.profile_id);
    byProgram.set(row.program_id, set);
  }
  return ok(byProgram);
}

/** program_id -> set of athlete ids reachable via a team assigned to that
 * program (program_teams -> team_memberships, so package buyers count), scoped to the given program ids. */
async function fetchTeamProgramAthletes(
  programIds: string[],
): Promise<Result<Map<string, Set<string>>>> {
  const supabase = await createClient();
  const { data: teamLinks, error: teamLinksError } = await supabase
    .from("program_teams")
    .select("program_id, team_id")
    .in("program_id", programIds);
  if (teamLinksError) return err(teamLinksError.message);

  const teamIds = [...new Set((teamLinks ?? []).map((row) => row.team_id))];
  if (teamIds.length === 0) return ok(new Map());

  const { data: members, error: membersError } = await supabase
    .from("team_memberships")
    .select("team_id, profile_id")
    .in("team_id", teamIds);
  if (membersError) return err(membersError.message);

  const athletesByTeam = new Map<string, string[]>();
  for (const row of members ?? []) {
    const list = athletesByTeam.get(row.team_id) ?? [];
    list.push(row.profile_id);
    athletesByTeam.set(row.team_id, list);
  }

  const byProgram = new Map<string, Set<string>>();
  for (const link of teamLinks ?? []) {
    const set = byProgram.get(link.program_id) ?? new Set<string>();
    for (const profileId of athletesByTeam.get(link.team_id) ?? []) {
      set.add(profileId);
    }
    byProgram.set(link.program_id, set);
  }
  return ok(byProgram);
}

/** Distinct athletes who can see each program, deduped across direct
 * assignment (program_athletes) and team-based assignment (program_teams ->
 * team_memberships) — an athlete reachable both ways counts once. Scoped to the
 * given program ids (the dashboard's 6 shown rows), so this never scans the
 * full assignment tables. */
async function fetchProgramAccessCounts(
  programIds: string[],
): Promise<Result<Map<string, number>>> {
  if (programIds.length === 0) return ok(new Map());

  const [directResult, teamResult] = await Promise.all([
    fetchDirectProgramAthletes(programIds),
    fetchTeamProgramAthletes(programIds),
  ]);
  if (!directResult.ok) return err(directResult.error);
  if (!teamResult.ok) return err(teamResult.error);

  const counts = new Map<string, number>();
  for (const programId of programIds) {
    const merged = new Set<string>(directResult.data.get(programId));
    for (const profileId of teamResult.data.get(programId) ?? []) {
      merged.add(profileId);
    }
    counts.set(programId, merged.size);
  }
  return ok(counts);
}

/** The dashboard's Programs card: the N programs with the most recent
 * completed session (falling back to updated_at for programs with none),
 * ranked via the `program_recency` view rather than pulling every session +
 * completion row into JS (see programProgress.service.ts for the pattern
 * this avoids at dashboard scope). */
export const listRecentProgramsByCompletion = cache(
  async (limit = 6): Promise<Result<ProgramDashboardRow[]>> => {
    try {
      const supabase = await createClient();
      const { data: recency, error: recencyError } = await supabase
        .from("program_recency")
        .select("program_id")
        .order("recency_at", { ascending: false })
        .limit(limit);
      if (recencyError) return err(recencyError.message);

      const orderedIds = (recency ?? []).map((row) => row.program_id);
      if (orderedIds.length === 0) return ok([]);

      const [programsResult, countsResult] = await Promise.all([
        supabase.from("programs").select("*").in("id", orderedIds),
        fetchProgramAccessCounts(orderedIds),
      ]);
      if (programsResult.error) return err(programsResult.error.message);
      if (!countsResult.ok) return err(countsResult.error);

      const byId = new Map(programsResult.data.map((row) => [row.id, row]));
      const rows = orderedIds
        .map((id) => byId.get(id))
        .filter((row): row is ProgramRow => row !== undefined)
        .map((row) => ({
          ...row,
          accessCount: countsResult.data.get(row.id) ?? 0,
        }));

      return ok(rows);
    } catch (e) {
      return err(toErrorMessage(e));
    }
  },
);

/** Just the base program row — the cheap critical-path read for the canvas
 * page's header, so it can render (and 404) before the full session tree
 * streams in via {@link getProgramById}. */
export async function getProgramHeader(
  id: string,
): Promise<Result<ProgramRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("programs")
      .select("*")
      .eq("id", id)
      .single();
    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function getProgramById(
  id: string,
): Promise<Result<ProgramWithSessions>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("programs")
      // The last editor's name rides along (embedded through both profile
      // foreign keys) instead of costing a second round-trip afterwards.
      .select(
        `*, sessions(${SESSION_SELECT}), updater:profiles!programs_updated_by_fkey(first_name, last_name), creator:profiles!programs_created_by_fkey(first_name, last_name)`,
      )
      .eq("id", id)
      .single();

    if (error) return err(error.message);

    const { updater, creator, ...raw } = data as unknown as RawProgram;
    const editor = raw.updated_by ? updater : creator;

    // The lookup tables are cached in-process (shared with listExercises /
    // listStyles / listUnitTypes on the same page).
    const [allCategories, allStyles, allUnitTypes] = await Promise.all([
      getExerciseCategoriesRaw(),
      getExerciseStylesRaw(),
      getUnitTypesRaw(),
    ]);

    const sessions = [...raw.sessions]
      .sort((a, b) => a.week_number - b.week_number || a.position - b.position)
      .map(({ blocks, ...session }) => ({
        ...session,
        blocks: shapeBlocksWithExercises(
          blocks,
          allCategories,
          allStyles,
          allUnitTypes,
        ),
      }));

    return ok({
      ...raw,
      sessions,
      updatedByName: formatProfileName(editor),
    });
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function createProgram(
  input: CreateProgramInput,
): Promise<Result<ProgramRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("programs")
      .insert({
        name: input.name,
        description: input.description ?? null,
        notes: input.notes ?? null,
        weeks: input.weeks,
        created_by: input.created_by,
      })
      .select()
      .single();

    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function updateProgram(
  id: string,
  input: UpdateProgramInput,
): Promise<Result<ProgramRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("programs")
      .update({
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && {
          description: input.description,
        }),
        ...(input.notes !== undefined && { notes: input.notes }),
        ...(input.weeks !== undefined && { weeks: input.weeks }),
        ...("form_id" in input && { form_id: input.form_id }),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Weeks aren't a stored entity — just a count on the program plus a
 * `week_number` on each session. Deleting one means dropping its sessions
 * (blocks/exercises cascade), shifting every later week's sessions down by
 * one, and decrementing the count to match. */
export async function deleteProgramWeek(
  programId: string,
  weekNumber: number,
): Promise<Result<ProgramRow>> {
  try {
    const supabase = await createClient();

    const { data: program, error: programError } = await supabase
      .from("programs")
      .select("weeks")
      .eq("id", programId)
      .single();
    if (programError) return err(programError.message);
    if (program.weeks <= 1) {
      return err("A program must have at least one week.");
    }

    const { error: deleteError } = await supabase
      .from("sessions")
      .delete()
      .eq("program_id", programId)
      .eq("week_number", weekNumber);
    if (deleteError) return err(deleteError.message);

    const { data: laterSessions, error: laterError } = await supabase
      .from("sessions")
      .select("id, week_number")
      .eq("program_id", programId)
      .gt("week_number", weekNumber);
    if (laterError) return err(laterError.message);

    for (const session of laterSessions ?? []) {
      const { error: shiftError } = await supabase
        .from("sessions")
        .update({ week_number: session.week_number - 1 })
        .eq("id", session.id);
      if (shiftError) return err(shiftError.message);
    }

    const { data, error } = await supabase
      .from("programs")
      .update({ weeks: program.weeks - 1 })
      .eq("id", programId)
      .select()
      .single();
    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Generalizes "+ Week" from a fixed +1 into +N — still just bumps the
 * count, no sessions created (weeks aren't a stored entity, see
 * deleteProgramWeek's comment above). */
export async function addBlankProgramWeeks(
  programId: string,
  count: number,
): Promise<Result<ProgramRow>> {
  try {
    if (count < 1) return err("Enter at least 1 week.");
    const supabase = await createClient();
    const { data: program, error } = await supabase
      .from("programs")
      .select("weeks")
      .eq("id", programId)
      .single();
    if (error) return err(error.message);
    return updateProgram(programId, { weeks: program.weeks + count });
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function publishProgram(id: string): Promise<Result<ProgramRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("programs")
      .update({ status: "active" })
      .eq("id", id)
      .select()
      .single();

    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function deleteProgram(id: string): Promise<Result<void>> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("programs").delete().eq("id", id);
    if (error) return err(error.message);
    return ok(undefined);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}
