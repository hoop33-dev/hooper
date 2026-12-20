"use client";

import { PAGE_SIZE, type Page } from "@/src/lib/pagination";
import {
  isExercisePlacement,
  isSequencePlacement,
} from "@/src/lib/sequenceDisplay";
import type { SequenceInput } from "@/src/services/sequence.service";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import type {
  ExerciseCategoryRow,
  ExerciseStyleRow,
  ExerciseWithDetails,
  LibrarySequenceWithDetails,
  SessionTemplateSummary,
  SessionWithBlocks,
  UnitTypeRow,
} from "@hooper/db";
import { BlockSequenceModal } from "../sequences/BlockSequenceModal";
import {
  SequenceSupportProvider,
  sequenceSupportFor,
  useSequenceSupport,
} from "../sequences/SequenceSupportContext";
import { useToast } from "../ui/Toast";
import { BlockExerciseMeasurementModal } from "./BlockExerciseMeasurementModal";
import { BlockList } from "./BlockList";
import { DragIndicatorContext } from "./dnd/DragIndicatorContext";
import { DragPreviewOverlay } from "./dnd/DragPreviewOverlay";
import { keepGhostUnderCursor } from "./dnd/keepGhostUnderCursor";
import type { CreateExerciseActions } from "./exerciseActionsProps";
import { primeLibraryPage, useKnownLibraryRows } from "./library/libraryStore";
import {
  useEditorLibraryPickers,
  type EditorLibraryPickers,
} from "./library/useEditorLibraryPickers";
import { SaveAsTemplatePopover } from "./SaveAsTemplatePopover";
import { SessionLibrarySidebar } from "./SessionLibrarySidebar";
import { SupersetRoundsModal } from "./SupersetRoundsModal";
import { useLibraryShortcuts } from "./useLibraryShortcuts";
import {
  useSessionViewState,
  type SessionViewActions,
} from "./useSessionViewState";
import { variantOptionsFor } from "./variantOptions";

interface SessionViewShellProps
  extends SessionViewActions, CreateExerciseActions {
  session: SessionWithBlocks;
  /** The exercises already placed here (with their variant families). The
   * library picker pages in the rest as the coach browses it. */
  exercises: ExerciseWithDetails[];
  categories: ExerciseCategoryRow[];
  sessionTemplates?: SessionTemplateSummary[];
  /** Sequences already known to the page; more are paged in by the picker. */
  sequences?: LibrarySequenceWithDetails[];
  /** The library's first exercise page, rendered with the page so the
   * picker shows it without a request of its own. */
  initialExercisePage?: Page<ExerciseWithDetails>;
  /** The block editor's own template, left out of its Blocks tab. */
  excludeTemplateId?: string;
  createSequenceAction?: (
    input: SequenceInput,
  ) => Promise<{ ok: boolean; error?: string; id?: string }>;
}

type SessionViewState = ReturnType<typeof useSessionViewState>;

const EMPTY_TEMPLATES: SessionTemplateSummary[] = [];
const EMPTY_SEQUENCES: LibrarySequenceWithDetails[] = [];

function SessionViewModals({
  state,
  exercises,
  styles,
  unitTypes,
  createUnitTypeAction,
  profileId,
}: {
  state: SessionViewState;
  exercises: ExerciseWithDetails[];
  styles: ExerciseStyleRow[];
  unitTypes: UnitTypeRow[];
  createUnitTypeAction?: CreateExerciseActions["createUnitTypeAction"];
  profileId: string;
}) {
  const sequenceSupport = useSequenceSupport();
  return (
    <>
      {state.blockActions.editingExercise &&
        isSequencePlacement(state.blockActions.editingExercise) &&
        sequenceSupport && (
          <BlockSequenceModal
            key={state.blockActions.editingExercise.id}
            blockExercise={state.blockActions.editingExercise}
            lockedSets={state.blockActions.editingSequenceRounds}
            linkedWeeks={state.editingExerciseLinkedWeeks}
            support={sequenceSupport}
            onClose={state.blockActions.closeExerciseEditor}
            onSave={state.blockActions.saveSequence}
          />
        )}
      {state.blockActions.editingExercise &&
        isExercisePlacement(state.blockActions.editingExercise) && (
          <BlockExerciseMeasurementModal
            blockExercise={state.blockActions.editingExercise}
            linkedWeeks={state.editingExerciseLinkedWeeks}
            onClose={state.blockActions.closeExerciseEditor}
            onSave={state.blockActions.saveExerciseMeasurement}
            variantOptions={variantOptionsFor(
              state.blockActions.editingExercise.exercise,
              exercises,
            )}
            styles={styles}
            unitTypes={unitTypes}
            createUnitTypeAction={createUnitTypeAction}
            profileId={profileId}
          />
        )}

      {state.blockActions.editingSupersetBlock && (
        <SupersetRoundsModal
          block={state.blockActions.editingSupersetBlock}
          exercises={exercises}
          styles={styles}
          unitTypes={unitTypes}
          createUnitTypeAction={createUnitTypeAction}
          profileId={profileId}
          onClose={state.blockActions.closeSupersetEditor}
          onSave={state.blockActions.saveSupersetMeasurements}
        />
      )}

      {state.blockActions.savingAsTemplateBlock && (
        <SaveAsTemplatePopover
          title="Save block as template"
          defaultName={state.blockActions.savingAsTemplateBlock.name}
          onClose={state.blockActions.closeSaveBlockAsTemplate}
          onSave={state.blockActions.submitSaveBlockAsTemplate}
        />
      )}
    </>
  );
}

/** Whether any modal is currently open on the session editor — the keyboard
 * shortcuts go inert while one is, so they don't fight a modal's own
 * inputs/focus. */
function isSessionModalOpen(state: SessionViewState): boolean {
  return (
    state.blockActions.editingExercise !== null ||
    state.blockActions.editingSupersetBlock !== null ||
    state.blockActions.savingAsTemplateBlock !== null
  );
}

/** Shift+W/Shift+A act on this page's single session (and, for Shift+A, its
 * last block) — split out of the Shell component so it stays under the
 * lint's max-lines-per-function limit. Not a hook itself (no React hooks
 * called), just a plain closure factory. */
function createQuickAddHandlers(
  sessionId: string,
  state: SessionViewState,
  pickers: EditorLibraryPickers,
  showError: (message: string) => void,
) {
  const filteredExercises = pickers.exercises.rows;
  const filteredBlockTemplates = pickers.blockTemplates;
  const filteredSequences = pickers.sequences?.rows;
  function onAddBlock() {
    state.blockActions.addBlock(sessionId, "New block");
  }

  function onAddSelected() {
    if (state.libraryPanel.tab === "sequences") {
      const sequence =
        filteredSequences?.[state.libraryPanel.selectedIndex ?? 0];
      if (!sequence || !state.blockActions.addSequenceToBlock) {
        showError("No sequences match your search.");
        return;
      }
      const lastBlock = state.blocks[state.blocks.length - 1];
      if (!lastBlock) {
        showError("Add a block to this session first.");
        return;
      }
      void state.blockActions.addSequenceToBlock(lastBlock.id, sequence.id);
      return;
    }
    if (state.libraryPanel.tab === "exercises") {
      const exercise = filteredExercises[state.libraryPanel.selectedIndex ?? 0];
      if (!exercise) {
        showError("No exercises match your search.");
        return;
      }
      const lastBlock = state.blocks[state.blocks.length - 1];
      if (!lastBlock) {
        showError("Add a block to this session first.");
        return;
      }
      state.blockActions.addExerciseToBlock(lastBlock.id, exercise.id);
      return;
    }
    const template =
      filteredBlockTemplates[state.libraryPanel.selectedIndex ?? 0];
    if (!template) {
      showError("No block templates match your search.");
      return;
    }
    state.blockActions.addBlockFromTemplate(sessionId, template.dragId);
  }

  return { onAddBlock, onAddSelected };
}

/** Computes the filtered library lists and wires up the Shift+F/B/W/A
 * shortcuts — split out of the Shell component so it stays under the lint's
 * max-lines-per-function limit. */
function useSessionLibraryShortcuts(
  sessionId: string,
  state: SessionViewState,
  withSequences: boolean,
  excludeTemplateId: string | undefined,
) {
  const { showError } = useToast();
  const pickers = useEditorLibraryPickers(state.libraryPanel, {
    size: PAGE_SIZE,
    withSequences,
    excludeTemplateId,
  });
  const { onAddBlock, onAddSelected } = createQuickAddHandlers(
    sessionId,
    state,
    pickers,
    showError,
  );

  useLibraryShortcuts({
    isModalOpen: isSessionModalOpen(state),
    onFocusExercises: state.libraryPanel.focusExercises,
    onFocusBlocks: state.libraryPanel.focusBlocks,
    onAddBlock,
    onAddSelected,
  });

  return { pickers, onAddSelected };
}

/** The DndContext + library sidebar + block list + modals — split out of
 * SessionViewShell so it stays under the lint's max-lines-per-function
 * limit (mirrors ProgramCanvasBody in ProgramCanvasShell.tsx). */
function SessionViewBody({
  session,
  exercises,
  categories,
  styles,
  unitTypes,
  state,
  pickers,
  onQuickAdd,
  saveBlockAsTemplateAction,
  createExerciseActions,
}: {
  session: SessionWithBlocks;
  exercises: ExerciseWithDetails[];
  categories: ExerciseCategoryRow[];
  styles: ExerciseStyleRow[];
  unitTypes: UnitTypeRow[];
  state: SessionViewState;
  pickers: EditorLibraryPickers;
  onQuickAdd: () => void;
  saveBlockAsTemplateAction: SessionViewActions["saveBlockAsTemplateAction"];
  createExerciseActions: CreateExerciseActions;
}) {
  return (
    <>
      <DndContext
        sensors={state.dnd.sensors}
        collisionDetection={state.dnd.collisionDetection}
        onDragStart={state.dnd.handleDragStart}
        onDragMove={state.dnd.handleDragMove}
        onDragEnd={state.dnd.handleDragEnd}
        onDragCancel={state.dnd.handleDragCancel}>
        <DragIndicatorContext.Provider value={state.dnd.indicator}>
          <SessionLibrarySidebar
            categories={categories}
            libraryPanel={state.libraryPanel}
            pickers={pickers}
            onQuickAdd={onQuickAdd}
            {...createExerciseActions}
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
            <BlockList
              sessionId={session.id}
              blocks={state.blocks}
              exercises={exercises}
              styles={styles}
              onOpenExercise={state.blockActions.openExerciseEditor}
              onRemoveExercise={state.blockActions.removeExerciseById}
              onRenameBlock={state.blockActions.renameBlock}
              onDeleteBlock={state.blockActions.deleteBlockById}
              onAddBlock={(name) =>
                state.blockActions.addBlock(session.id, name)
              }
              onAddExerciseToBlock={state.blockActions.addExerciseToBlock}
              onAddSequenceToBlock={state.blockActions.addSequenceToBlock}
              onUpdateBlock={state.blockActions.updateBlockSettings}
              onSaveBlockAsTemplate={
                saveBlockAsTemplateAction
                  ? (blockId) =>
                      state.blockActions.openSaveBlockAsTemplate(
                        state.blocks.find((b) => b.id === blockId) ?? null,
                      )
                  : undefined
              }
            />
          </div>
          <DragOverlay
            dropAnimation={state.dnd.dropAnimation}
            modifiers={[keepGhostUnderCursor]}>
            <DragPreviewOverlay
              activeId={state.dnd.activeId}
              blocks={state.blocks}
              exercisesById={state.exercisesById}
              blockTemplateNamesById={state.blockTemplateNamesById}
              sessionTemplatesById={state.sessionTemplatesById}
              sequencesById={state.sequencesById}
            />
          </DragOverlay>
        </DragIndicatorContext.Provider>
      </DndContext>

      <SessionViewModals
        state={state}
        exercises={exercises}
        styles={styles}
        unitTypes={unitTypes}
        createUnitTypeAction={createExerciseActions.createUnitTypeAction}
        profileId={createExerciseActions.profileId}
      />
    </>
  );
}

export function SessionViewShell({
  session,
  exercises: exerciseSeed,
  categories,
  styles,
  unitTypes,
  sessionTemplates: templateSeed = EMPTY_TEMPLATES,
  excludeTemplateId,
  initialExercisePage,
  profileId,
  createExerciseAction,
  updateExerciseAction,
  updateExerciseVideoUrlAction,
  replaceExercisePhotosAction,
  createCategoryAction,
  createStyleAction,
  createUnitTypeAction,
  sequences,
  createSequenceAction,
  ...actions
}: SessionViewShellProps) {
  if (initialExercisePage) {
    primeLibraryPage(
      "exercises",
      { q: "", page: 1, size: PAGE_SIZE },
      initialExercisePage,
    );
  }
  // Sequences only show where the page can actually place them.
  const withSequences = !!actions.addSequenceToBlockAction;
  // Everything the page knows: the server's seed plus every row a picker
  // has paged in, so drops, previews and variant options always resolve.
  const exercises = useKnownLibraryRows("exercises", exerciseSeed);
  const sessionTemplates = useKnownLibraryRows("blocks", templateSeed);
  const knownSequences = useKnownLibraryRows(
    "sequences",
    sequences ?? EMPTY_SEQUENCES,
  );
  const sequenceList = withSequences ? knownSequences : undefined;
  const state = useSessionViewState(
    session,
    exercises,
    actions,
    sessionTemplates,
    sequenceList,
  );

  const { pickers, onAddSelected } = useSessionLibraryShortcuts(
    session.id,
    state,
    withSequences,
    excludeTemplateId,
  );

  const createExerciseActions: CreateExerciseActions = {
    profileId,
    createExerciseAction,
    updateExerciseAction,
    updateExerciseVideoUrlAction,
    replaceExercisePhotosAction,
    createCategoryAction,
    styles,
    createStyleAction,
    unitTypes,
    createUnitTypeAction,
  };

  return (
    <SequenceSupportProvider
      value={sequenceSupportFor(
        sequenceList,
        exercises,
        categories,
        unitTypes,
        createSequenceAction,
      )}>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SessionViewBody
          session={session}
          exercises={exercises}
          categories={categories}
          styles={styles}
          unitTypes={unitTypes}
          state={state}
          pickers={pickers}
          onQuickAdd={onAddSelected}
          saveBlockAsTemplateAction={actions.saveBlockAsTemplateAction}
          createExerciseActions={createExerciseActions}
        />
      </div>
    </SequenceSupportProvider>
  );
}
