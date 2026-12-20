import { getDescendantIds } from "@/src/lib/categoryTree";
import {
  EXERCISE_PHOTO_CAPTION_MAX,
  EXERCISE_PHOTOS_BUCKET,
  EXERCISE_PHOTOS_MAX,
} from "@/src/lib/exercisePhotos";
import { PAGE_SIZE, type ListParams, type Page } from "@/src/lib/pagination";
import type { Result } from "@/src/lib/result";
import { err, ok, toErrorMessage } from "@/src/lib/result";
import { createClient } from "@/src/lib/supabase/server";
import { isYoutubeUrl } from "@/src/lib/videoEmbed";
import { computeVideoOrientation } from "@/src/lib/videoOrientation";
import type {
  ExerciseCategoryRow,
  ExercisePhotoRow,
  ExerciseRow,
  ExerciseStyleRow,
  ExerciseVideoSource,
  ExerciseWithDetails,
  UnitTypeRow,
} from "@hooper/db";
import { getExerciseCategoriesRaw } from "./exerciseCategory.service";
import { getExerciseStylesRaw } from "./exerciseStyle.service";
import { getUnitTypesRaw } from "./unitType.service";

export type CreateExerciseInput = {
  name: string;
  description?: string;
  videoUrl?: string | null;
  videoSource?: ExerciseVideoSource | null;
  categoryIds: string[];
  unitTypeIds: string[];
  /** The base exercise this is a variant of — omit/null for a base exercise. */
  parentId?: string | null;
  defaultStyleId?: string | null;
  created_by: string;
};

export type UpdateExerciseInput = {
  name?: string;
  description?: string;
  videoUrl?: string | null;
  videoSource?: ExerciseVideoSource | null;
  categoryIds: string[];
  unitTypeIds: string[];
  parentId?: string | null;
  defaultStyleId?: string | null;
};

export type RawExercise = ExerciseRow & {
  exercise_category_links: { category_id: string }[];
  exercise_unit_types: { unit_type_id: string; position: number }[];
  /** Optional so a select that leaves photos out still shapes — every
   * select that feeds the edit modal must include it, though, or saving
   * would wipe the exercise's photos. */
  exercise_photos?: ExercisePhotoRow[];
};

export function toExerciseWithDetails(
  raw: RawExercise,
  allCategories: ExerciseCategoryRow[],
  allStyles: ExerciseStyleRow[],
  allUnitTypes: UnitTypeRow[],
): ExerciseWithDetails {
  const categoryIds = new Set(
    raw.exercise_category_links.map((l) => l.category_id),
  );
  const categories = allCategories.filter((c) => categoryIds.has(c.id));
  const sortedUnitTypeLinks = [...raw.exercise_unit_types].sort(
    (a, b) => a.position - b.position,
  );
  const unitTypeIds = sortedUnitTypeLinks.map((u) => u.unit_type_id);
  const unitTypeById = new Map(allUnitTypes.map((u) => [u.id, u.name]));
  const unitTypes = unitTypeIds
    .map((id) => unitTypeById.get(id))
    .filter(Boolean) as string[];
  const defaultStyle =
    allStyles.find((s) => s.id === raw.default_style_id) ?? null;
  const { exercise_photos, ...rest } = raw;
  const photos = [...(exercise_photos ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  return {
    ...rest,
    photos,
    categories,
    unitTypes,
    unitTypeIds,
    defaultStyle,
    variants: [],
  };
}

/** Attaches each base exercise's variants (the other exercises whose
 * parent_id points back at it) — single-level, so a variant's own
 * `variants` stays empty. */
function withVariants(exercises: ExerciseWithDetails[]): ExerciseWithDetails[] {
  return exercises.map((ex) =>
    ex.parent_id
      ? ex
      : { ...ex, variants: exercises.filter((v) => v.parent_id === ex.id) },
  );
}

export type ExerciseListOptions = {
  search?: string;
  categoryId?: string;
};

export async function listExercises(
  opts?: ExerciseListOptions,
): Promise<Result<ExerciseWithDetails[]>> {
  try {
    const supabase = await createClient();

    let query = supabase
      .from("exercises")
      .select(
        "*, exercise_category_links(category_id), exercise_unit_types(unit_type_id, position), exercise_photos(*)",
      )
      .order("name");

    if (opts?.search) {
      query = query.ilike("name", `%${opts.search}%`);
    }

    if (opts?.categoryId) {
      query = query.in(
        "id",
        supabase
          .from("exercise_category_links")
          .select("exercise_id")
          .eq("category_id", opts.categoryId) as unknown as string[],
      );
    }

    const { data, error } = await query;
    if (error) return err(error.message);

    const [allCategories, allStyles, allUnitTypes] = await Promise.all([
      getExerciseCategoriesRaw(),
      getExerciseStylesRaw(),
      getUnitTypesRaw(),
    ]);
    const exercises = withVariants(
      (data ?? []).map((raw) =>
        toExerciseWithDetails(
          raw as unknown as RawExercise,
          allCategories,
          allStyles,
          allUnitTypes,
        ),
      ),
    );

    return ok(exercises);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

const EXERCISE_SELECT =
  "*, exercise_category_links(category_id), exercise_unit_types(unit_type_id, position), exercise_photos(*)";

/** Loads exercises by id (plus, with `withVariantsOf`, every variant of
 * those ids) and shapes them, with each base's `variants` attached. */
async function loadExercisesWithVariants(
  ids: string[],
  withVariantsOf: string[] = [],
): Promise<Result<Map<string, ExerciseWithDetails>>> {
  if (ids.length === 0) return ok(new Map());
  const supabase = await createClient();
  const filter = withVariantsOf.length
    ? `id.in.(${ids.join(",")}),parent_id.in.(${withVariantsOf.join(",")})`
    : `id.in.(${ids.join(",")})`;
  const [{ data, error }, allCategories, allStyles, allUnitTypes] =
    await Promise.all([
      supabase
        .from("exercises")
        .select(EXERCISE_SELECT)
        .or(filter)
        .order("name"),
      getExerciseCategoriesRaw(),
      getExerciseStylesRaw(),
      getUnitTypesRaw(),
    ]);
  if (error) return err(error.message);
  const shaped = withVariants(
    (data ?? []).map((raw) =>
      toExerciseWithDetails(
        raw as unknown as RawExercise,
        allCategories,
        allStyles,
        allUnitTypes,
      ),
    ),
  );
  return ok(new Map(shaped.map((ex) => [ex.id, ex])));
}

export type ExercisePageOptions = ListParams & {
  /** Narrow to this category and everything under it. */
  categoryId?: string;
  /** The editors' pickers list base exercises only. */
  basesOnly?: boolean;
  pageSize?: number;
};

/**
 * One page of exercises, best match first (the `search_exercise_ids` RPC
 * ranks exactly like `scoreMatch`), each base with its variants attached.
 *
 * Without `basesOnly` the rows are what the library table lists: base
 * exercises, plus any matching variant whose base didn't match.
 */
export async function listExercisesPage({
  page,
  q,
  categoryId,
  basesOnly = false,
  pageSize = PAGE_SIZE,
}: ExercisePageOptions): Promise<Result<Page<ExerciseWithDetails>>> {
  try {
    const supabase = await createClient();
    // The lookup tables are cached in-process, so starting them now keeps
    // them off the critical path.
    const lookups = Promise.all([
      getExerciseCategoriesRaw(),
      getExerciseStylesRaw(),
      getUnitTypesRaw(),
    ]);
    const categoryIds = categoryId
      ? [categoryId, ...getDescendantIds(categoryId, (await lookups)[0])]
      : null;
    const args = {
      p_query: q,
      p_category_ids: categoryIds,
      p_bases_only: basesOnly,
      p_limit: pageSize,
      p_offset: (Math.max(1, page) - 1) * pageSize,
    };

    // One round-trip: the ranked ids, the total and the rows (with their
    // variants) together.
    const { data, error } = await supabase.rpc("search_exercises_page", args);
    if (error && error.code !== FUNCTION_NOT_FOUND) return err(error.message);
    if (error) return listExercisesPageTwoStep(args, page, pageSize);

    const { total, ids, rows } = data as {
      total: number;
      ids: string[];
      rows: RawExercise[];
    };
    const [allCategories, allStyles, allUnitTypes] = await lookups;
    const byId = new Map(
      withVariants(
        rows.map((raw) =>
          toExerciseWithDetails(raw, allCategories, allStyles, allUnitTypes),
        ),
      ).map((ex) => [ex.id, ex]),
    );
    return ok({ rows: pickInOrder(ids, byId), total, page, pageSize });
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** PostgREST's "function not found" — `search_exercises_page` isn't in this
 * database yet (its migration hasn't been applied). */
const FUNCTION_NOT_FOUND = "PGRST202";

function pickInOrder(
  ids: string[],
  byId: Map<string, ExerciseWithDetails>,
): ExerciseWithDetails[] {
  return ids
    .map((id) => byId.get(id))
    .filter((ex): ex is ExerciseWithDetails => ex !== undefined);
}

/** The pre-`search_exercises_page` path: ranked ids first, then the rows.
 * Kept as a fallback so the app works before that migration is applied. */
async function listExercisesPageTwoStep(
  args: {
    p_query: string;
    p_category_ids: string[] | null;
    p_bases_only: boolean;
    p_limit: number;
    p_offset: number;
  },
  page: number,
  pageSize: number,
): Promise<Result<Page<ExerciseWithDetails>>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("search_exercise_ids", args)
    .single();
  if (error) return err(error.message);
  const { total, ids } = data as { total: number; ids: string[] };
  const loaded = await loadExercisesWithVariants(ids, ids);
  if (!loaded.ok) return err(loaded.error);
  return ok({ rows: pickInOrder(ids, loaded.data), total, page, pageSize });
}

/** One exercise with its variants — the `/exercises/[id]` deep link, which
 * may point at an exercise that isn't on the current page. */
export async function getExerciseWithVariants(
  id: string,
): Promise<Result<ExerciseWithDetails | null>> {
  try {
    const loaded = await loadExercisesWithVariants([id], [id]);
    if (!loaded.ok) return err(loaded.error);
    return ok(loaded.data.get(id) ?? null);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** The variant families of every exercise placed in these blocks — what an
 * editor page seeds its exercise lookup with instead of the whole library
 * (the library picker pages in the rest). Bounded by the program's size. */
/**
 * The exercises a program / session / block already uses, plus each one's
 * whole family (its base and every sibling variant), so the editor's
 * measurement modal can offer variants without the full library loaded.
 */
export async function listExerciseFamiliesForBlocks(
  blocks: {
    exercises: {
      exercise: { id: string; parent_id: string | null } | null;
    }[];
  }[],
): Promise<Result<ExerciseWithDetails[]>> {
  // The blocks already carry each placed exercise (with its parent_id), so
  // the family bases are known without a lookup query.
  const baseIds = [
    ...new Set(
      blocks.flatMap((b) =>
        b.exercises.flatMap((e) =>
          e.exercise ? [e.exercise.parent_id ?? e.exercise.id] : [],
        ),
      ),
    ),
  ];
  try {
    const loaded = await loadExercisesWithVariants(baseIds, baseIds);
    if (!loaded.ok) return err(loaded.error);
    return ok([...loaded.data.values()]);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export type ExerciseOption = Pick<ExerciseRow, "id" | "name">;

/** Every base exercise's id and name — the edit modal's "variant of" picker. */
export async function listBaseExerciseOptions(): Promise<
  Result<ExerciseOption[]>
> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("exercises")
      .select("id, name")
      .is("parent_id", null)
      .order("name");
    if (error) return err(error.message);
    return ok(data ?? []);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Just what the category / style / unit-type managers need to list and
 * count each one's exercises — no photos, descriptions or shaping. */
export type CatalogExerciseRef = {
  id: string;
  name: string;
  default_style_id: string | null;
  categoryIds: string[];
  unitTypeIds: string[];
};

export async function listCatalogExerciseRefs(): Promise<
  Result<CatalogExerciseRef[]>
> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("exercises")
      .select(
        "id, name, default_style_id, exercise_category_links(category_id), exercise_unit_types(unit_type_id)",
      )
      .order("name");
    if (error) return err(error.message);
    type Raw = {
      id: string;
      name: string;
      default_style_id: string | null;
      exercise_category_links: { category_id: string }[];
      exercise_unit_types: { unit_type_id: string }[];
    };
    return ok(
      ((data ?? []) as unknown as Raw[]).map((row) => ({
        id: row.id,
        name: row.name,
        default_style_id: row.default_style_id,
        categoryIds: row.exercise_category_links.map((l) => l.category_id),
        unitTypeIds: row.exercise_unit_types.map((u) => u.unit_type_id),
      })),
    );
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

async function insertCategoryLinks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  exerciseId: string,
  categoryIds: string[],
): Promise<string | null> {
  if (categoryIds.length === 0) return null;
  const { error } = await supabase.from("exercise_category_links").insert(
    categoryIds.map((category_id) => ({
      exercise_id: exerciseId,
      category_id,
    })),
  );
  return error?.message ?? null;
}

async function insertUnitTypes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  exerciseId: string,
  unitTypeIds: string[],
): Promise<string | null> {
  if (unitTypeIds.length === 0) return null;
  const { error } = await supabase.from("exercise_unit_types").insert(
    unitTypeIds.map((unit_type_id, position) => ({
      exercise_id: exerciseId,
      unit_type_id,
      position,
    })),
  );
  return error?.message ?? null;
}

/** Linked demo videos are YouTube-only — uploads and clears are unaffected. */
function videoLinkError(
  videoUrl: string | null | undefined,
  videoSource: ExerciseVideoSource | null | undefined,
): string | null {
  if (videoSource === "link" && videoUrl && !isYoutubeUrl(videoUrl)) {
    return "Video link must be a YouTube URL.";
  }
  return null;
}

export async function createExercise(
  input: CreateExerciseInput,
): Promise<Result<ExerciseRow>> {
  try {
    const linkError = videoLinkError(input.videoUrl, input.videoSource);
    if (linkError) return err(linkError);

    const supabase = await createClient();

    const video_orientation = input.videoUrl
      ? await computeVideoOrientation(input.videoUrl, input.videoSource ?? null)
      : null;

    const { data, error } = await supabase
      .from("exercises")
      .insert({
        name: input.name,
        description: input.description ?? null,
        video_url: input.videoUrl ?? null,
        video_source: input.videoSource ?? null,
        video_orientation,
        parent_id: input.parentId ?? null,
        default_style_id: input.defaultStyleId ?? null,
        created_by: input.created_by,
      })
      .select()
      .single();

    if (error) return err(error.message);

    const linkErr = await insertCategoryLinks(
      supabase,
      data.id,
      input.categoryIds,
    );
    if (linkErr) return err(linkErr);

    const unitErr = await insertUnitTypes(supabase, data.id, input.unitTypeIds);
    if (unitErr) return err(unitErr);

    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

async function videoUpdateFields(
  input: UpdateExerciseInput,
): Promise<
  Pick<
    ExerciseRow,
    "video_url" | "video_source" | "video_orientation" | "video_thumbnail_url"
  >
> {
  return {
    video_url: input.videoUrl ?? null,
    video_source: input.videoSource ?? null,
    video_orientation: input.videoUrl
      ? await computeVideoOrientation(input.videoUrl, input.videoSource ?? null)
      : null,
    // Only ever set by updateExerciseVideoUrl (the upload-specific write
    // path) — this function only runs for the clear/set-link cases, both
    // of which make any previously-uploaded thumbnail stale.
    video_thumbnail_url: null,
  };
}

export async function updateExercise(
  id: string,
  input: UpdateExerciseInput,
): Promise<Result<ExerciseRow>> {
  try {
    if ("videoUrl" in input) {
      const linkError = videoLinkError(input.videoUrl, input.videoSource);
      if (linkError) return err(linkError);
    }

    const supabase = await createClient();

    const updatePayload: Partial<ExerciseRow> = {};
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.description !== undefined)
      updatePayload.description = input.description;
    if ("videoUrl" in input) {
      Object.assign(updatePayload, await videoUpdateFields(input));
    }
    if ("parentId" in input) updatePayload.parent_id = input.parentId ?? null;
    if ("defaultStyleId" in input)
      updatePayload.default_style_id = input.defaultStyleId ?? null;

    const { data, error } = await supabase
      .from("exercises")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (error) return err(error.message);

    await supabase
      .from("exercise_category_links")
      .delete()
      .eq("exercise_id", id);
    await supabase.from("exercise_unit_types").delete().eq("exercise_id", id);

    const linkErr = await insertCategoryLinks(supabase, id, input.categoryIds);
    if (linkErr) return err(linkErr);

    const unitErr = await insertUnitTypes(supabase, id, input.unitTypeIds);
    if (unitErr) return err(unitErr);

    return ok(data);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function deleteExercise(id: string): Promise<Result<void>> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("exercises").delete().eq("id", id);
    if (error) return err(error.message);
    return ok(undefined);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export async function updateExerciseVideoUrl(
  id: string,
  videoUrl: string,
  videoSource: ExerciseVideoSource,
  thumbnailUrl?: string | null,
): Promise<Result<void>> {
  try {
    const supabase = await createClient();
    const video_orientation = await computeVideoOrientation(
      videoUrl,
      videoSource,
    );
    const { error } = await supabase
      .from("exercises")
      .update({
        video_url: videoUrl,
        video_source: videoSource,
        video_orientation,
        video_thumbnail_url: thumbnailUrl ?? null,
      })
      .eq("id", id);
    if (error) return err(error.message);
    return ok(undefined);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

export type ExercisePhotoInput = { storagePath: string; caption: string };

/** Replaces an exercise's photo rows wholesale (atomic delete + re-insert
 * via RPC — there's no UPDATE policy). The files are already uploaded
 * by the browser; the public URL is derived here from the storage path, and
 * the path must sit in this exercise's folder ({profileId}/{exerciseId}/…)
 * so a caller can't attach someone else's object. */
export async function replaceExercisePhotos(
  exerciseId: string,
  photos: ExercisePhotoInput[],
): Promise<Result<void>> {
  try {
    if (photos.length > EXERCISE_PHOTOS_MAX)
      return err(`An exercise can have at most ${EXERCISE_PHOTOS_MAX} photos.`);
    for (const p of photos) {
      const caption = p.caption.trim();
      if (!caption) return err("Each photo needs a caption.");
      if (caption.length > EXERCISE_PHOTO_CAPTION_MAX)
        return err(
          `Photo captions must be ${EXERCISE_PHOTO_CAPTION_MAX} characters or fewer.`,
        );
      if (p.storagePath.split("/")[1] !== exerciseId)
        return err("Invalid photo upload.");
    }

    const supabase = await createClient();
    // Delete + insert run in one transaction (replace_exercise_photos), so a
    // failed insert can't leave the exercise with its old photos gone.
    const { error } = await supabase.rpc("replace_exercise_photos", {
      p_exercise_id: exerciseId,
      p_photos: photos.map((p) => ({
        storage_path: p.storagePath,
        url: supabase.storage
          .from(EXERCISE_PHOTOS_BUCKET)
          .getPublicUrl(p.storagePath).data.publicUrl,
        caption: p.caption.trim(),
      })),
    });
    if (error) return err(error.message);
    return ok(undefined);
  } catch (e) {
    return err(toErrorMessage(e));
  }
}
