import { ExerciseLibraryShell } from "@/src/components/portal/exercises/ExerciseLibraryShell";
import { ExerciseLibrarySkeleton } from "@/src/components/portal/exercises/ExerciseLibrarySkeleton";
import type { ExerciseFormData } from "@/src/components/portal/exercises/ExerciseModal";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import {
  emptyPage,
  firstParam,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import {
  getExerciseWithVariants,
  listBaseExerciseOptions,
  listExercisesPage,
} from "@/src/services/exercise.service";
import { listCategories } from "@/src/services/exerciseCategory.service";
import { listStyles } from "@/src/services/exerciseStyle.service";
import { listUnitTypes } from "@/src/services/unitType.service";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import {
  createExerciseAction,
  deleteExerciseAction,
  replaceExercisePhotosAction,
  updateExerciseAction,
  updateExerciseVideoUrlAction,
} from "./actions";
import { createCategoryAction } from "./categories/actions";
import { createStyleAction } from "./styles/actions";
import { createUnitTypeAction } from "./unit-types/actions";

/** Shared by /exercises and /exercises/[id] — the latter renders the same
 * library with the edit modal for that exercise pre-opened, so the URL
 * stays in sync with whichever exercise's modal is open. */
export function ExercisesPageContent({
  editExerciseId,
  searchParams,
}: {
  editExerciseId?: string;
  searchParams: SearchParams;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Exercise Library"
        subtitle="Create and manage exercises for your training programs"
      />
      <Suspense fallback={<ExerciseLibrarySkeleton />}>
        <ExerciseLibraryData
          editExerciseId={editExerciseId}
          searchParams={searchParams}
        />
      </Suspense>
    </div>
  );
}

async function ExerciseLibraryData({
  editExerciseId,
  searchParams,
}: {
  editExerciseId?: string;
  searchParams: SearchParams;
}) {
  const params = parseListParams(searchParams);
  const categoryId = firstParam(searchParams, "category");
  const [
    exercisesResult,
    categoriesResult,
    stylesResult,
    unitTypesResult,
    profileResult,
    baseOptionsResult,
    editResult,
  ] = await Promise.all([
    listExercisesPage({ ...params, categoryId }),
    listCategories(),
    listStyles(),
    listUnitTypes(),
    getCoachProfileId(),
    listBaseExerciseOptions(),
    editExerciseId ? getExerciseWithVariants(editExerciseId) : null,
  ]);

  const page = exercisesResult.ok
    ? exercisesResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const categories = categoriesResult.ok ? categoriesResult.data : [];
  const styles = stylesResult.ok ? stylesResult.data : [];
  const unitTypes = unitTypesResult.ok ? unitTypesResult.data : [];
  const profileId = profileResult.ok ? profileResult.data : "";
  const baseExerciseOptions = baseOptionsResult.ok
    ? baseOptionsResult.data
    : [];
  const editExercise = editResult?.ok ? editResult.data : null;

  // The deep-linked exercise may be on any page, so it's looked up by id.
  if (editExerciseId && !editExercise) notFound();

  const outOfRange = pastEndRedirect(
    editExerciseId ? `/exercises/${editExerciseId}` : "/exercises",
    searchParams,
    page,
  );
  if (outOfRange) redirect(outOfRange);

  async function wrappedCreate(data: ExerciseFormData) {
    "use server";
    return createExerciseAction({ ...data, created_by: profileId });
  }

  return (
    <ExerciseLibraryShell
      page={page}
      q={params.q}
      categoryId={categoryId}
      editExercise={editExercise}
      baseExerciseOptions={baseExerciseOptions}
      loadError={exercisesResult.ok ? null : exercisesResult.error}
      categories={categories}
      styles={styles}
      unitTypes={unitTypes}
      profileId={profileId}
      createAction={wrappedCreate}
      updateAction={updateExerciseAction}
      deleteAction={deleteExerciseAction}
      updateVideoUrlAction={updateExerciseVideoUrlAction}
      replacePhotosAction={replaceExercisePhotosAction}
      createCategoryAction={createCategoryAction}
      createStyleAction={createStyleAction}
      createUnitTypeAction={createUnitTypeAction}
    />
  );
}
