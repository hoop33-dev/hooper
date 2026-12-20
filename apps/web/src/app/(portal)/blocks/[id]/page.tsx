import type { ExerciseFormData } from "@/src/components/portal/exercises/ExerciseModal";
import { SessionViewShell } from "@/src/components/portal/programs/SessionViewShell";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import { PAGE_SIZE } from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import type {
  AddExerciseToBlockInput,
  CreateBlockInput,
} from "@/src/services/block.service";
import {
  listExerciseFamiliesForBlocks,
  listExercisesPage,
} from "@/src/services/exercise.service";
import { listCategories } from "@/src/services/exerciseCategory.service";
import { listStyles } from "@/src/services/exerciseStyle.service";
import { getSessionTemplateById } from "@/src/services/sessionTemplate.service";
import { listUnitTypes } from "@/src/services/unitType.service";
import type { SessionWithBlocks } from "@hooper/db";
import { notFound } from "next/navigation";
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
  addExerciseToBlockTemplateAction,
  addSequenceToBlockTemplateAction,
  createBlockTemplateAction,
  createBlockTemplateFromTemplateAction,
  createBlockTemplatesFromSessionTemplateAction,
  deleteBlockTemplateAction,
  getLinkedWeeksForTemplateExerciseAction,
  removeExerciseFromBlockTemplateAction,
  reorderBlockTemplateExercisesAction,
  reorderBlockTemplatesAction,
  updateBlockTemplateAction,
  updateBlockTemplateExerciseAction,
} from "../actions";

async function createBlockAction(input: CreateBlockInput) {
  "use server";
  return createBlockTemplateAction({
    session_template_id: input.session_id,
    name: input.name,
  });
}

async function addExerciseToBlockAction(input: AddExerciseToBlockInput) {
  "use server";
  const { block_id, ...rest } = input;
  return addExerciseToBlockTemplateAction({
    block_template_id: block_id,
    ...rest,
  });
}

async function addSequenceToBlockAction(input: {
  block_id: string;
  sequence_id?: string;
}) {
  "use server";
  return addSequenceToBlockTemplateAction({
    block_template_id: input.block_id,
    sequence_id: input.sequence_id,
  });
}

async function createBlockFromTemplateAction(input: {
  session_id: string;
  block_template_id: string;
}) {
  "use server";
  return createBlockTemplateFromTemplateAction({
    session_template_id: input.session_id,
    block_template_id: input.block_template_id,
  });
}

async function createBlocksFromSessionTemplateAction(input: {
  session_id: string;
  session_template_id: string;
}) {
  "use server";
  return createBlockTemplatesFromSessionTemplateAction({
    session_template_id: input.session_id,
    source_session_template_id: input.session_template_id,
  });
}

async function loadBlockTemplatePageData(templateId: string) {
  const [
    templateResult,
    categoriesResult,
    stylesResult,
    unitTypesResult,
    profileResult,
    exercisePageResult,
  ] = await Promise.all([
    getSessionTemplateById(templateId),
    listCategories(),
    listStyles(),
    listUnitTypes(),
    getCoachProfileId(),
    // The library panel's first page, fetched alongside so the panel
    // doesn't have to request it after the page hydrates.
    listExercisesPage({ page: 1, q: "", basesOnly: true, pageSize: PAGE_SIZE }),
  ]);

  // Only the exercises this template uses (and their variant families): the
  // library panel pages through the rest on demand, as do blocks/sequences.
  const exercisesResult = templateResult.ok
    ? await listExerciseFamiliesForBlocks(templateResult.data.blocks)
    : null;

  return {
    template: templateResult,
    exercises: exercisesResult?.ok ? exercisesResult.data : [],
    categories: categoriesResult.ok ? categoriesResult.data : [],
    styles: stylesResult.ok ? stylesResult.data : [],
    unitTypes: unitTypesResult.ok ? unitTypesResult.data : [],
    profileId: profileResult.ok ? profileResult.data : "",
    initialExercisePage: exercisePageResult.ok
      ? exercisePageResult.data
      : undefined,
  };
}

export default async function BlockTemplateEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const {
    template: templateResult,
    exercises,
    categories,
    styles,
    unitTypes,
    profileId,
    initialExercisePage,
  } = await loadBlockTemplatePageData(id);

  if (!templateResult.ok) notFound();

  const template = templateResult.data;

  async function wrappedCreateExercise(data: ExerciseFormData) {
    "use server";
    return createExerciseAction({ ...data, created_by: profileId });
  }

  // SessionViewShell/useSessionViewState only ever read `.id` and `.blocks`
  // off the session they're given — every other SessionWithBlocks field
  // below is unused padding to satisfy the type, since a template has no
  // program/week/position/link concept of its own (see templateShaping.ts).
  const sessionShape: SessionWithBlocks = {
    id: template.id,
    program_id: "",
    week_number: 1,
    name: template.name,
    position: 0,
    link_group_id: null,
    created_at: template.created_at,
    updated_at: template.updated_at,
    blocks: template.blocks,
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <PageHeader
        title={template.name}
        subtitle="Block Library template"
        backHref="/blocks"
        breadcrumbs={[
          { label: "Block Library", href: "/blocks" },
          { label: template.name },
        ]}
      />
      <SessionViewShell
        session={sessionShape}
        exercises={exercises}
        initialExercisePage={initialExercisePage}
        categories={categories}
        styles={styles}
        unitTypes={unitTypes}
        // Its Blocks tab leaves this template out: dragging a template into
        // its own editor would nest a copy of it inside itself, which the
        // Block Library has no way to undo.
        excludeTemplateId={template.id}
        createBlockAction={createBlockAction}
        updateBlockAction={updateBlockTemplateAction}
        deleteBlockAction={deleteBlockTemplateAction}
        reorderBlocksAction={reorderBlockTemplatesAction}
        addExerciseToBlockAction={addExerciseToBlockAction}
        addSequenceToBlockAction={addSequenceToBlockAction}
        createSequenceAction={createSequenceAction}
        updateBlockExerciseAction={updateBlockTemplateExerciseAction}
        removeExerciseFromBlockAction={removeExerciseFromBlockTemplateAction}
        reorderBlockExercisesAction={reorderBlockTemplateExercisesAction}
        getLinkedWeeksForExerciseAction={
          getLinkedWeeksForTemplateExerciseAction
        }
        createBlockFromTemplateAction={createBlockFromTemplateAction}
        createBlocksFromSessionTemplateAction={
          createBlocksFromSessionTemplateAction
        }
        profileId={profileId}
        createExerciseAction={wrappedCreateExercise}
        updateExerciseAction={updateExerciseAction}
        updateExerciseVideoUrlAction={updateExerciseVideoUrlAction}
        replaceExercisePhotosAction={replaceExercisePhotosAction}
        createCategoryAction={createCategoryAction}
        createStyleAction={createStyleAction}
        createUnitTypeAction={createUnitTypeAction}
      />
    </div>
  );
}
