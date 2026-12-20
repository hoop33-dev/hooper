import type { ExerciseFormData } from "@/src/components/portal/exercises/ExerciseModal";
import { ProgramCanvasHeader } from "@/src/components/portal/programs/ProgramCanvasHeader";
import { ProgramCanvasShell } from "@/src/components/portal/programs/ProgramCanvasShell";
import { ProgramDetailActions } from "@/src/components/portal/programs/ProgramDetailActions";
import { ProgramHeaderCollapseProvider } from "@/src/components/portal/programs/ProgramHeaderCollapseContext";
import { ShortcutsButton } from "@/src/components/portal/programs/ShortcutsButton";
import { ProgramCanvasSkeleton } from "@/src/components/portal/ui/CanvasSkeleton";
import { TRAY_PAGE_SIZE } from "@/src/lib/pagination";
import { getCoachProfile } from "@/src/services/auth.service";
import {
  listExerciseFamiliesForBlocks,
  listExercisesPage,
} from "@/src/services/exercise.service";
import { listCategories } from "@/src/services/exerciseCategory.service";
import { listStyles } from "@/src/services/exerciseStyle.service";
import { listForms } from "@/src/services/form.service";
import {
  getProgramById,
  getProgramHeader,
} from "@/src/services/program.service";
import { listUnitTypes } from "@/src/services/unitType.service";
import type { FormSummary, ProgramRow } from "@hooper/db";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  createBlockFromTemplateAction,
  createBlocksFromSessionTemplateAction,
  createSessionFromTemplateAction,
  saveBlockAsTemplateAction,
  saveSessionAsTemplateAction,
} from "../../blocks/actions";
import {
  createExerciseAction,
  replaceExercisePhotosAction,
  updateExerciseAction,
  updateExerciseVideoUrlAction,
} from "../../exercises/actions";
import { createCategoryAction } from "../../exercises/categories/actions";
import { createStyleAction } from "../../exercises/styles/actions";
import { createUnitTypeAction } from "../../exercises/unit-types/actions";
import { createSequenceAction } from "../../sequences/actions";
import {
  attachFormToProgramAction,
  deleteProgramAction,
  getImportSourceProgramAction,
  publishProgramAction,
  updateProgramAction,
} from "../actions";
import {
  addBlankProgramWeeksAction,
  addExerciseToBlockAction,
  addSequenceToBlockAction,
  copyProgramWeeksAction,
  createBlockAction,
  createSessionAction,
  deleteBlockAction,
  deleteProgramWeekAction,
  deleteSessionAction,
  duplicateProgramWeeksAction,
  duplicateSessionAction,
  listEligibleImportSourcesAction,
  removeExerciseFromBlockAction,
  reorderBlockExercisesAction,
  reorderBlocksAction,
  reorderSessionsAction,
  setLinkedWeeksAction,
  updateBlockAction,
  updateBlockExerciseAction,
  updateSessionNameAction,
} from "./actions";

async function loadProgramCanvasPageData(id: string) {
  const [
    programResult,
    categoriesResult,
    stylesResult,
    unitTypesResult,
    profileResult,
    exercisePageResult,
  ] = await Promise.all([
    getProgramById(id),
    listCategories(),
    listStyles(),
    listUnitTypes(),
    getCoachProfile(),
    // The tray's first page, fetched alongside the program so the tray
    // doesn't have to request it after the page hydrates.
    listExercisesPage({
      page: 1,
      q: "",
      basesOnly: true,
      pageSize: TRAY_PAGE_SIZE,
    }),
  ]);

  // Only the exercises this program uses (and their variant families): the
  // library tray pages through the rest on demand, as do blocks/sequences.
  const exercisesResult = programResult.ok
    ? await listExerciseFamiliesForBlocks(
        programResult.data.sessions.flatMap((s) => s.blocks),
      )
    : null;

  return {
    program: programResult,
    exercises: exercisesResult?.ok ? exercisesResult.data : [],
    categories: categoriesResult.ok ? categoriesResult.data : [],
    styles: stylesResult.ok ? stylesResult.data : [],
    unitTypes: unitTypesResult.ok ? unitTypesResult.data : [],
    profileId: profileResult.ok ? profileResult.data.id : "",
    initialExercisePage: exercisePageResult.ok
      ? exercisePageResult.data
      : undefined,
  };
}

function ProgramCanvasPageHeader({
  program,
  forms,
  coachName,
}: {
  program: ProgramRow;
  forms: FormSummary[];
  coachName: string;
}) {
  return (
    <ProgramCanvasHeader
      title={program.name}
      backHref="/programs"
      breadcrumbs={[
        { label: "Programs", href: "/programs" },
        { label: program.name },
      ]}
      action={
        <ProgramDetailActions
          program={program}
          coachName={coachName}
          forms={forms}
          updateAction={updateProgramAction}
          deleteAction={deleteProgramAction}
          publishAction={publishProgramAction}
          attachFormAction={attachFormToProgramAction}
          shortcutsButton={
            <ShortcutsButton key="shortcuts" variant="program" />
          }
        />
      }
    />
  );
}

export default async function ProgramCanvasPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Start the session tree now so it loads alongside the header rather than
  // after it; it streams in behind <Suspense> when ready.
  const canvasData = loadProgramCanvasPageData(id);

  // Critical path: enough to render (and 404) the header immediately.
  const [headerResult, formsResult, profileResult] = await Promise.all([
    getProgramHeader(id),
    listForms(),
    getCoachProfile(),
  ]);

  if (!headerResult.ok) notFound();

  const forms = formsResult.ok ? formsResult.data : [];
  const coachName = profileResult.ok
    ? [profileResult.data.first_name, profileResult.data.last_name]
        .filter(Boolean)
        .join(" ")
    : "";

  return (
    <ProgramHeaderCollapseProvider>
      <div className="flex h-full flex-col overflow-hidden">
        <ProgramCanvasPageHeader
          program={headerResult.data}
          forms={forms}
          coachName={coachName}
        />
        <Suspense fallback={<ProgramCanvasSkeleton />}>
          <ProgramCanvasData data={canvasData} />
        </Suspense>
      </div>
    </ProgramHeaderCollapseProvider>
  );
}

async function ProgramCanvasData({
  data,
}: {
  data: ReturnType<typeof loadProgramCanvasPageData>;
}) {
  const {
    program: programResult,
    exercises,
    categories,
    styles,
    unitTypes,
    profileId,
    initialExercisePage,
  } = await data;

  if (!programResult.ok) notFound();

  async function wrappedSaveBlockAsTemplate(blockId: string, name: string) {
    "use server";
    return saveBlockAsTemplateAction(blockId, name, profileId);
  }

  async function wrappedSaveSessionAsTemplate(sessionId: string, name: string) {
    "use server";
    return saveSessionAsTemplateAction(sessionId, name, profileId);
  }

  async function wrappedCreateExercise(data: ExerciseFormData) {
    "use server";
    return createExerciseAction({ ...data, created_by: profileId });
  }

  return (
    <ProgramCanvasShell
      program={programResult.data}
      exercises={exercises}
      initialExercisePage={initialExercisePage}
      categories={categories}
      styles={styles}
      unitTypes={unitTypes}
      createSessionAction={createSessionAction}
      updateSessionNameAction={updateSessionNameAction}
      deleteSessionAction={deleteSessionAction}
      duplicateSessionAction={duplicateSessionAction}
      setLinkedWeeksAction={setLinkedWeeksAction}
      reorderSessionsAction={reorderSessionsAction}
      createBlockAction={createBlockAction}
      updateBlockAction={updateBlockAction}
      deleteBlockAction={deleteBlockAction}
      reorderBlocksAction={reorderBlocksAction}
      addExerciseToBlockAction={addExerciseToBlockAction}
      addSequenceToBlockAction={addSequenceToBlockAction}
      createSequenceAction={createSequenceAction}
      updateBlockExerciseAction={updateBlockExerciseAction}
      removeExerciseFromBlockAction={removeExerciseFromBlockAction}
      reorderBlockExercisesAction={reorderBlockExercisesAction}
      updateProgramAction={updateProgramAction}
      deleteProgramWeekAction={deleteProgramWeekAction}
      addBlankProgramWeeksAction={addBlankProgramWeeksAction}
      listEligibleImportSourcesAction={listEligibleImportSourcesAction}
      getImportSourceProgramAction={getImportSourceProgramAction}
      copyProgramWeeksAction={copyProgramWeeksAction}
      duplicateProgramWeeksAction={duplicateProgramWeeksAction}
      saveBlockAsTemplateAction={wrappedSaveBlockAsTemplate}
      saveSessionAsTemplateAction={wrappedSaveSessionAsTemplate}
      createBlockFromTemplateAction={createBlockFromTemplateAction}
      createBlocksFromSessionTemplateAction={
        createBlocksFromSessionTemplateAction
      }
      createSessionFromTemplateAction={createSessionFromTemplateAction}
      profileId={profileId}
      createExerciseAction={wrappedCreateExercise}
      updateExerciseAction={updateExerciseAction}
      updateExerciseVideoUrlAction={updateExerciseVideoUrlAction}
      replaceExercisePhotosAction={replaceExercisePhotosAction}
      createCategoryAction={createCategoryAction}
      createStyleAction={createStyleAction}
      createUnitTypeAction={createUnitTypeAction}
    />
  );
}
