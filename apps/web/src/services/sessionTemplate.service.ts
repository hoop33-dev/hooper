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
  EnteredBy,
  SessionRow,
  SessionTemplateRow,
  SessionTemplateSummary,
  SessionTemplateWithBlocks,
} from "@hooper/db";
import { cache } from "react";
import type { SupabaseClient } from "./block.service";
import { getExerciseCategoriesRaw } from "./exerciseCategory.service";
import { getExerciseStylesRaw } from "./exerciseStyle.service";
import { copySequenceSteps } from "./sequenceSteps";
import {
  SESSION_TEMPLATE_SELECT,
  shapeSessionTemplate,
  type RawSessionTemplate,
} from "./templateShaping";
import { getUnitTypesRaw } from "./unitType.service";

export type CreateSessionTemplateInput = { name: string; created_by: string };

export type CreateSessionFromTemplateInput = {
  session_template_id: string;
  program_id: string;
  week_number: number;
};

const TEMPLATE_SUMMARY_SELECT =
  "*, block_templates(id, name, block_template_exercises(count))";
/** Same, limited to templates with at least one block (`!inner`). */
const NON_EMPTY_TEMPLATE_SUMMARY_SELECT =
  "*, block_templates(id, name, block_template_exercises(count)), has_blocks:block_templates!inner(id)";

type RawSummaryBlock = {
  id: string;
  name: string;
  block_template_exercises: { count: number }[] | { count: number };
};

type RawTemplateSummary = { block_templates: unknown; has_blocks?: unknown };

function toTemplateSummary({
  block_templates,
  has_blocks: _,
  ...t
}: RawTemplateSummary): SessionTemplateSummary {
  return {
    ...t,
    blocks: (block_templates as RawSummaryBlock[]).map((b) => ({
      id: b.id,
      name: b.name,
      exerciseCount: Array.isArray(b.block_template_exercises)
        ? (b.block_template_exercises[0]?.count ?? 0)
        : (b.block_template_exercises?.count ?? 0),
    })),
  } as unknown as SessionTemplateSummary;
}

/** One page of block-library templates, most recently edited first. Also
 * what the editors' Blocks picker pages through. */
export async function listSessionTemplatesPage({
  page,
  q,
  pageSize = PAGE_SIZE,
  nonEmptyOnly = false,
  excludeId,
}: ListParams & {
  pageSize?: number;
  /** The editors' picker skips templates with no blocks (nothing to drag). */
  nonEmptyOnly?: boolean;
  /** The block editor leaves out the template being edited. */
  excludeId?: string;
}): Promise<Result<Page<SessionTemplateSummary>>> {
  try {
    const supabase = await createClient();
    const result = await fetchPage(
      () => {
        let query = supabase
          .from("session_templates")
          .select(
            nonEmptyOnly
              ? NON_EMPTY_TEMPLATE_SUMMARY_SELECT
              : TEMPLATE_SUMMARY_SELECT,
            { count: "exact" },
          );
        if (excludeId) query = query.neq("id", excludeId);
        if (q) query = query.or(ilikeAnyFilter(["name"], q));
        return query.order("updated_at", { ascending: false }).order("id");
      },
      page,
      pageSize,
    );
    if (!result.ok) return err(result.error);
    return ok(
      mapPage(
        result.data,
        (result.data.rows as unknown as RawTemplateSummary[]).map(
          toTemplateSummary,
        ),
      ),
    );
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Request-scoped dedup: the Blocks library page and every program / session
 * canvas page read the template list. Does not persist across navigations. */
export const listSessionTemplates = cache(
  async (): Promise<Result<SessionTemplateSummary[]>> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("session_templates")
        .select(TEMPLATE_SUMMARY_SELECT)
        .order("updated_at", { ascending: false });
      if (error) return err(error.message);
      return ok((data ?? []).map(toTemplateSummary));
    } catch (e) {
      return err(toErrorMessage(e));
    }
  },
);

export async function getSessionTemplateById(
  id: string,
): Promise<Result<SessionTemplateWithBlocks>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("session_templates")
      .select(SESSION_TEMPLATE_SELECT)
      .eq("id", id)
      .single();
    if (error) return err(error.message);

    const [allCategories, allStyles, allUnitTypes] = await Promise.all([
      getExerciseCategoriesRaw(),
      getExerciseStylesRaw(),
      getUnitTypesRaw(),
    ]);

    return ok(
      shapeSessionTemplate(
        data as unknown as RawSessionTemplate,
        allCategories,
        allStyles,
        allUnitTypes,
      ),
    );
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function createSessionTemplate(
  input: CreateSessionTemplateInput,
): Promise<Result<SessionTemplateRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("session_templates")
      .insert({ name: input.name, created_by: input.created_by })
      .select()
      .single();
    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function updateSessionTemplateName(
  id: string,
  name: string,
): Promise<Result<SessionTemplateRow>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("session_templates")
      .update({ name })
      .eq("id", id)
      .select()
      .single();
    if (error) return err(error.message);
    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function deleteSessionTemplate(id: string): Promise<Result<void>> {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("session_templates")
      .delete()
      .eq("id", id);
    if (error) return err(error.message);
    return ok(undefined);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

type SourceBlockExercise = {
  id: string;
  exercise_id: string | null;
  sequence_name: string | null;
  sequence_description: string | null;
  source_sequence_id: string | null;
  position: number;
  sets: number;
  notes: string | null;
  block_exercise_measurements: {
    position: number;
    set_index: number;
    unit_type: string;
    value: number | null;
    value_entered_by: EnteredBy;
    value_unit: string | null;
  }[];
};
type SourceBlock = {
  id: string;
  name: string;
  color: string;
  position: number;
  is_superset: boolean;
  sets: number | null;
  block_exercises: SourceBlockExercise[];
};
type SourceSession = SessionRow & { blocks: SourceBlock[] };

/** Source → copy id pairs for the sequence placements in a batch copy,
 * matched by insert order. */
function sequencePairs(
  sources: { id: string; exercise_id: string | null; sets: number }[],
  copies: { id: string }[],
) {
  return sources.flatMap((be, i) =>
    be.exercise_id === null
      ? [{ from: be.id, to: copies[i].id, sets: be.sets }]
      : [],
  );
}

async function fetchSourceSession(
  supabase: SupabaseClient,
  id: string,
): Promise<SourceSession | null> {
  const { data } = await supabase
    .from("sessions")
    .select("*, blocks(*, block_exercises(*, block_exercise_measurements(*)))")
    .eq("id", id)
    .single();
  return (data as unknown as SourceSession) ?? null;
}

/** Copies a real session's blocks/exercises/measurements into a brand-new
 * template — the "save this session for reuse" entry point. */
export async function saveSessionAsTemplate(
  sessionId: string,
  name: string,
  createdBy: string,
): Promise<Result<SessionTemplateRow>> {
  try {
    const supabase = await createClient();
    const source = await fetchSourceSession(supabase, sessionId);
    if (!source) return err("Session not found.");

    const { data: sessionTemplate, error: templateError } = await supabase
      .from("session_templates")
      .insert({ name, created_by: createdBy })
      .select()
      .single();
    if (templateError) return err(templateError.message);

    if (source.blocks.length === 0) return ok(sessionTemplate);

    const { data: newBlockTemplates, error: blocksError } = await supabase
      .from("block_templates")
      .insert(
        source.blocks.map((block) => ({
          session_template_id: sessionTemplate.id,
          name: block.name,
          color: block.color,
          position: block.position,
          is_superset: block.is_superset,
          sets: block.sets,
        })),
      )
      .select();
    if (blocksError) return err(blocksError.message);

    const blockExerciseRows = source.blocks.flatMap((block, i) =>
      block.block_exercises.map((be) => ({
        block_template_id: newBlockTemplates[i].id,
        exercise_id: be.exercise_id,
        sequence_name: be.sequence_name,
        sequence_description: be.sequence_description,
        source_sequence_id: be.source_sequence_id,
        position: be.position,
        sets: be.sets,
        notes: be.notes,
      })),
    );
    if (blockExerciseRows.length === 0) return ok(sessionTemplate);

    const { data: newBlockExercises, error: exercisesError } = await supabase
      .from("block_template_exercises")
      .insert(blockExerciseRows)
      .select();
    if (exercisesError) return err(exercisesError.message);

    const sourceBlockExercises = source.blocks.flatMap(
      (block) => block.block_exercises,
    );
    const stepsResult = await copySequenceSteps(
      supabase,
      "placement",
      "template",
      sequencePairs(sourceBlockExercises, newBlockExercises),
    );
    if (!stepsResult.ok) return err(stepsResult.error);
    const measurementRows = sourceBlockExercises.flatMap((be, i) =>
      be.block_exercise_measurements.map((m) => ({
        block_template_exercise_id: newBlockExercises[i].id,
        position: m.position,
        set_index: m.set_index,
        unit_type: m.unit_type,
        value: m.value,
        value_entered_by: m.value_entered_by,
        value_unit: m.value_unit,
      })),
    );
    if (measurementRows.length > 0) {
      const { error: measurementsError } = await supabase
        .from("block_template_exercise_measurements")
        .insert(measurementRows);
      if (measurementsError) return err(measurementsError.message);
    }

    return ok(sessionTemplate);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

type SourceTemplateBlockExercise = {
  id: string;
  exercise_id: string | null;
  sequence_name: string | null;
  sequence_description: string | null;
  source_sequence_id: string | null;
  position: number;
  sets: number;
  notes: string | null;
  block_template_exercise_measurements: {
    position: number;
    set_index: number;
    unit_type: string;
    value: number | null;
    value_entered_by: EnteredBy;
    value_unit: string | null;
  }[];
};
type SourceTemplateBlock = {
  id: string;
  name: string;
  color: string;
  position: number;
  is_superset: boolean;
  sets: number | null;
  block_template_exercises: SourceTemplateBlockExercise[];
};
type SourceSessionTemplate = SessionTemplateRow & {
  block_templates: SourceTemplateBlock[];
};

async function nextSessionPosition(
  supabase: SupabaseClient,
  programId: string,
  weekNumber: number,
): Promise<number> {
  const { data } = await supabase
    .from("sessions")
    .select("position")
    .eq("program_id", programId)
    .eq("week_number", weekNumber)
    .order("position", { ascending: false })
    .limit(1);
  return data && data.length > 0 ? data[0].position + 1 : 0;
}

/** Copies a template's blocks (and their exercises/measurements) into an
 * already-created real session — the shared tail of
 * createSessionFromTemplate. */
async function copyTemplateBlocksIntoSession(
  supabase: SupabaseClient,
  newSessionId: string,
  sourceBlockTemplates: SourceTemplateBlock[],
): Promise<Result<void>> {
  if (sourceBlockTemplates.length === 0) return ok(undefined);

  const { data: newBlocks, error: blocksError } = await supabase
    .from("blocks")
    .insert(
      sourceBlockTemplates.map((block) => ({
        session_id: newSessionId,
        name: block.name,
        color: block.color,
        position: block.position,
        is_superset: block.is_superset,
        sets: block.sets,
      })),
    )
    .select();
  if (blocksError) return err(blocksError.message);

  const blockExerciseRows = sourceBlockTemplates.flatMap((block, i) =>
    block.block_template_exercises.map((be) => ({
      block_id: newBlocks[i].id,
      exercise_id: be.exercise_id,
      sequence_name: be.sequence_name,
      sequence_description: be.sequence_description,
      source_sequence_id: be.source_sequence_id,
      position: be.position,
      sets: be.sets,
      notes: be.notes,
    })),
  );
  if (blockExerciseRows.length === 0) return ok(undefined);

  const { data: newBlockExercises, error: exercisesError } = await supabase
    .from("block_exercises")
    .insert(blockExerciseRows)
    .select();
  if (exercisesError) return err(exercisesError.message);

  const sourceBlockExercises = sourceBlockTemplates.flatMap(
    (block) => block.block_template_exercises,
  );
  const stepsResult = await copySequenceSteps(
    supabase,
    "template",
    "placement",
    sequencePairs(sourceBlockExercises, newBlockExercises),
  );
  if (!stepsResult.ok) return err(stepsResult.error);
  const measurementRows = sourceBlockExercises.flatMap((be, i) =>
    be.block_template_exercise_measurements.map((m) => ({
      block_exercise_id: newBlockExercises[i].id,
      position: m.position,
      set_index: m.set_index,
      unit_type: m.unit_type,
      value: m.value,
      value_entered_by: m.value_entered_by,
      value_unit: m.value_unit,
    })),
  );
  if (measurementRows.length === 0) return ok(undefined);

  const { error: measurementsError } = await supabase
    .from("block_exercise_measurements")
    .insert(measurementRows);
  return measurementsError ? err(measurementsError.message) : ok(undefined);
}

/** Copies a template's blocks/exercises/measurements into a brand-new real
 * session — the "+ Add session > From template" entry point. Never linked:
 * this is always a fresh, independent copy. */
export async function createSessionFromTemplate(
  input: CreateSessionFromTemplateInput,
): Promise<Result<SessionRow>> {
  try {
    const supabase = await createClient();
    const { data: template, error } = await supabase
      .from("session_templates")
      .select(
        "*, block_templates(*, block_template_exercises(*, block_template_exercise_measurements(*)))",
      )
      .eq("id", input.session_template_id)
      .single();
    if (error) return err(error.message);
    const source = template as unknown as SourceSessionTemplate;

    const position = await nextSessionPosition(
      supabase,
      input.program_id,
      input.week_number,
    );

    const { data: newSession, error: sessionError } = await supabase
      .from("sessions")
      .insert({
        program_id: input.program_id,
        week_number: input.week_number,
        name: source.name,
        position,
      })
      .select()
      .single();
    if (sessionError) return err(sessionError.message);

    const copyResult = await copyTemplateBlocksIntoSession(
      supabase,
      newSession.id,
      source.block_templates,
    );
    if (!copyResult.ok) return err(copyResult.error);

    return ok(newSession);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}
