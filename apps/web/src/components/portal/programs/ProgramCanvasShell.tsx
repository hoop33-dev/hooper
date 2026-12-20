"use client";

import { TRAY_PAGE_SIZE, type Page } from "@/src/lib/pagination";
import type { SequenceInput } from "@/src/services/sequence.service";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import type {
  ExerciseCategoryRow,
  ExerciseStyleRow,
  ExerciseWithDetails,
  LibrarySequenceWithDetails,
  ProgramWithSessions,
  SessionTemplateSummary,
  UnitTypeRow,
} from "@hooper/db";
import {
  SequenceSupportProvider,
  sequenceSupportFor,
} from "../sequences/SequenceSupportContext";
import { useToast } from "../ui/Toast";
import { DragIndicatorContext } from "./dnd/DragIndicatorContext";
import { DragPreviewOverlay } from "./dnd/DragPreviewOverlay";
import { keepGhostUnderCursor } from "./dnd/keepGhostUnderCursor";
import type { CreateExerciseActions } from "./exerciseActionsProps";
import { primeLibraryPage, useKnownLibraryRows } from "./library/libraryStore";
import {
  useEditorLibraryPickers,
  type EditorLibraryPickers,
} from "./library/useEditorLibraryPickers";
import { useProgramHeaderCollapse } from "./ProgramHeaderCollapseContext";
import { ProgramLibraryShelf } from "./ProgramLibraryShelf";
import { SaveAsTemplatePopover } from "./SaveAsTemplatePopover";
import { SessionCanvasRow } from "./SessionCanvasRow";
import { SessionModals } from "./SessionModals";
import { useLibraryShortcuts } from "./useLibraryShortcuts";
import {
  useProgramCanvasState,
  type ProgramCanvasActions,
} from "./useProgramCanvasState";
import { WeekAddModal } from "./WeekAddModal";
import { WeekTabStrip } from "./WeekTabStrip";

interface ProgramCanvasShellProps
  extends ProgramCanvasActions, CreateExerciseActions {
  program: ProgramWithSessions;
  /** The exercises already placed in the program (with their variant
   * families). The library tray pages in the rest as the coach browses. */
  exercises: ExerciseWithDetails[];
  categories: ExerciseCategoryRow[];
  sessionTemplates?: SessionTemplateSummary[];
  /** Sequences already known to the page; more are paged in by the tray. */
  sequences?: LibrarySequenceWithDetails[];
  /** The library's first exercise page, rendered with the page so the
   * picker shows it without a request of its own. */
  initialExercisePage?: Page<ExerciseWithDetails>;
  createSequenceAction?: (
    input: SequenceInput,
  ) => Promise<{ ok: boolean; error?: string; id?: string }>;
}

type CanvasState = ReturnType<typeof useProgramCanvasState>;

const EMPTY_TEMPLATES: SessionTemplateSummary[] = [];
const EMPTY_SEQUENCES: LibrarySequenceWithDetails[] = [];

/** Only offered once the page has wired up a real save action — a block or
 * session opened outside a program context (e.g. the template editor
 * itself) never passes these. */
function saveBlockAsTemplateHandler(state: CanvasState, enabled: boolean) {
  if (!enabled) return undefined;
  return (blockId: string) =>
    state.blockActions.openSaveBlockAsTemplate(
      state.weekSessions
        .flatMap((s) => s.blocks)
        .find((b) => b.id === blockId) ?? null,
    );
}

function CanvasDragOverlay({ state }: { state: CanvasState }) {
  return (
    <DragOverlay
      dropAnimation={state.dnd.dropAnimation}
      modifiers={[keepGhostUnderCursor]}>
      <DragPreviewOverlay
        activeId={state.dnd.activeId}
        blocks={state.weekSessions.flatMap((s) => s.blocks)}
        exercisesById={state.exercisesById}
        blockTemplateNamesById={state.blockTemplateNamesById}
        sessionTemplatesById={state.sessionTemplatesById}
        sessions={state.weekSessions}
        sequencesById={state.sequencesById}
      />
    </DragOverlay>
  );
}

function ProgramCanvasBody({
  program,
  categories,
  styles,
  state,
  onSaveBlockAsTemplate,
  saveSessionAsTemplateEnabled,
  createExerciseActions,
  pickers,
  onQuickAdd,
  headerCollapsed,
  onToggleHeaderCollapsed,
}: {
  program: ProgramWithSessions;
  categories: ExerciseCategoryRow[];
  styles: ExerciseStyleRow[];
  state: CanvasState;
  onSaveBlockAsTemplate: ((blockId: string) => void) | undefined;
  saveSessionAsTemplateEnabled: boolean;
  createExerciseActions: CreateExerciseActions;
  pickers: EditorLibraryPickers;
  onQuickAdd: () => void;
  headerCollapsed: boolean;
  onToggleHeaderCollapsed: () => void;
}) {
  return (
    <>
      <WeekTabStrip
        totalWeeks={program.weeks}
        selectedWeek={state.selectedWeek}
        onSelect={state.selectWeek}
        onOpenAddWeek={state.openWeekAddModal}
        onDeleteWeek={state.deleteWeek}
        updatedAt={program.updated_at}
        updatedByName={program.updatedByName}
        headerCollapsed={headerCollapsed}
        onToggleHeaderCollapsed={onToggleHeaderCollapsed}
      />
      <SessionCanvasRow
        programId={program.id}
        weekNumber={state.selectedWeek}
        sessions={state.weekSessions}
        styles={styles}
        onRenameSession={(session) =>
          state.setSessionModal({ type: "rename", session })
        }
        onDuplicateSession={(session) =>
          state.setSessionModal({ type: "duplicate", session })
        }
        onDeleteSession={state.handleDeleteSession}
        onSaveSessionAsTemplate={
          saveSessionAsTemplateEnabled
            ? (session) =>
                state.setSessionModal({ type: "saveAsTemplate", session })
            : undefined
        }
        onAddSession={() =>
          state.setSessionModal({
            type: "create",
            weekNumber: state.selectedWeek,
          })
        }
        onAddBlock={(sessionId) =>
          state.blockActions.addBlock(sessionId, "New block")
        }
        onOpenExercise={state.blockActions.openExerciseEditor}
        onRemoveExercise={(_blockId, exerciseRowId) =>
          state.blockActions.removeExerciseById(exerciseRowId)
        }
        onRenameBlock={state.blockActions.renameBlock}
        onDeleteBlock={state.blockActions.deleteBlockById}
        onSaveBlockAsTemplate={onSaveBlockAsTemplate}
        onUpdateBlock={state.blockActions.updateBlockSettings}
      />
      <ProgramLibraryShelf
        categories={categories}
        libraryPanel={state.libraryPanel}
        pickers={pickers}
        onQuickAdd={onQuickAdd}
        {...createExerciseActions}
      />
      <CanvasDragOverlay state={state} />
    </>
  );
}

/** Last session in the currently-viewed week — the shared target for the
 * Shift+W/Shift+A "quick add" shortcuts (see createQuickAddHandlers). */
function lastWeekSession(state: CanvasState) {
  return state.weekSessions[state.weekSessions.length - 1];
}

/** Shift+W/Shift+A act on the last session (and, for Shift+A, its last
 * block) in the currently-viewed week — split out of the Shell component so
 * it stays under the lint's max-lines-per-function limit. Not a hook itself
 * (no React hooks called), just a plain closure factory. */
function createQuickAddHandlers(
  state: CanvasState,
  pickers: EditorLibraryPickers,
  showError: (message: string) => void,
) {
  const filteredExercises = pickers.exercises.rows;
  const filteredBlockTemplates = pickers.blockTemplates;
  const filteredSequences = pickers.sequences?.rows;
  function onAddBlock() {
    const lastSession = lastWeekSession(state);
    if (!lastSession) {
      showError("Add a session to this week first.");
      return;
    }
    state.blockActions.addBlock(lastSession.id, "New block");
  }

  function onAddSelected() {
    const lastSession = lastWeekSession(state);
    if (!lastSession) {
      showError("Add a session to this week first.");
      return;
    }
    if (state.libraryPanel.tab === "sequences") {
      const sequence =
        filteredSequences?.[state.libraryPanel.selectedIndex ?? 0];
      if (!sequence || !state.blockActions.addSequenceToBlock) {
        showError("No sequences match your search.");
        return;
      }
      const lastBlock = lastSession.blocks[lastSession.blocks.length - 1];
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
      const lastBlock = lastSession.blocks[lastSession.blocks.length - 1];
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
    state.blockActions.addBlockFromTemplate(lastSession.id, template.dragId);
  }

  return { onAddBlock, onAddSelected };
}

/** Whether any modal is currently open on the program canvas — the keyboard
 * shortcuts go inert while one is, so they don't fight a modal's own
 * inputs/focus. */
function isProgramModalOpen(state: CanvasState): boolean {
  return (
    state.sessionModal !== null ||
    state.blockActions.editingExercise !== null ||
    state.blockActions.editingSupersetBlock !== null ||
    state.blockActions.savingAsTemplateBlock !== null ||
    state.weekAddModalOpen
  );
}

/** Computes the filtered library lists and wires up the Shift+F/B/Q/W/A
 * shortcuts — split out of the Shell component so it stays under the lint's
 * max-lines-per-function limit. */
function useProgramLibraryShortcuts(
  state: CanvasState,
  headerCollapsed: boolean,
  setHeaderCollapsed: (value: boolean) => void,
  withSequences: boolean,
) {
  const { showError } = useToast();
  const pickers = useEditorLibraryPickers(state.libraryPanel, {
    size: TRAY_PAGE_SIZE,
    withSequences,
  });
  const { onAddBlock, onAddSelected } = createQuickAddHandlers(
    state,
    pickers,
    showError,
  );

  useLibraryShortcuts({
    isModalOpen: isProgramModalOpen(state),
    onFocusExercises: state.libraryPanel.focusExercises,
    onFocusBlocks: state.libraryPanel.focusBlocks,
    onAddSession: () =>
      state.setSessionModal({ type: "create", weekNumber: state.selectedWeek }),
    onAddBlock,
    onAddSelected,
    // Shift+E drives the header band and library panel as one. When both
    // agree it just flips them; when they disagree it collapses both first
    // (so the next press is guaranteed to expand both), rather than toggling
    // each independently and never reaching a clean shared state.
    onToggleCollapseAll: () => {
      const anyExpanded = state.libraryPanel.open || !headerCollapsed;
      state.libraryPanel.setOpen(!anyExpanded);
      setHeaderCollapsed(anyExpanded);
    },
  });

  return { pickers, onAddSelected };
}

function ProgramCanvasModals({
  state,
  totalWeeks,
  exercises,
  styles,
  unitTypes,
  createUnitTypeAction,
  profileId,
}: {
  state: CanvasState;
  totalWeeks: number;
  exercises: ExerciseWithDetails[];
  styles: ExerciseStyleRow[];
  unitTypes: UnitTypeRow[];
  createUnitTypeAction?: CreateExerciseActions["createUnitTypeAction"];
  profileId: string;
}) {
  const seedExerciseName =
    state.sessionModal?.type === "create" && state.sessionModal.seedExerciseId
      ? state.exercisesById.get(state.sessionModal.seedExerciseId)?.name
      : undefined;

  return (
    <>
      <SessionModals
        sessionModal={state.sessionModal}
        onCloseSessionModal={() => state.setSessionModal(null)}
        existingSessions={state.sessions}
        totalWeeks={totalWeeks}
        exercises={exercises}
        styles={styles}
        unitTypes={unitTypes}
        createUnitTypeAction={createUnitTypeAction}
        profileId={profileId}
        linkedWeeks={state.linkedWeeksForSessionModal}
        seedExerciseName={seedExerciseName}
        onCreateSession={state.handleCreateSession}
        onRenameSession={state.handleRenameSession}
        onDuplicateSession={state.handleDuplicateSession}
        onSaveSessionAsTemplate={state.handleSaveSessionAsTemplate}
        editingExercise={state.blockActions.editingExercise}
        editingExerciseLinkedWeeks={state.linkedWeeksForEditingExercise}
        onCloseExerciseEditor={state.blockActions.closeExerciseEditor}
        onSaveExerciseMeasurement={state.blockActions.saveExerciseMeasurement}
        editingSequenceRounds={state.blockActions.editingSequenceRounds}
        onSaveSequence={state.blockActions.saveSequence}
        editingSupersetBlock={state.blockActions.editingSupersetBlock}
        onCloseSupersetEditor={state.blockActions.closeSupersetEditor}
        onSaveSupersetMeasurements={state.blockActions.saveSupersetMeasurements}
      />
      {state.blockActions.savingAsTemplateBlock && (
        <SaveAsTemplatePopover
          title="Save block as template"
          defaultName={state.blockActions.savingAsTemplateBlock.name}
          onClose={state.blockActions.closeSaveBlockAsTemplate}
          onSave={state.blockActions.submitSaveBlockAsTemplate}
        />
      )}
      {state.weekAddModalOpen && (
        <WeekAddModal
          eligibleSources={state.eligibleImportSources}
          selectedSourceId={state.selectedImportSourceId}
          onSelectSource={state.selectImportSource}
          selectedSourceProgram={state.selectedImportSourceProgram}
          currentProgram={{ weeks: totalWeeks, sessions: state.sessions }}
          defaultDuplicateWeek={state.selectedWeek}
          saving={state.savingWeekAdd}
          onClose={state.closeWeekAddModal}
          onSubmitBlank={state.submitAddBlankWeeks}
          onSubmitImport={state.submitImportProgramWeeks}
          onSubmitDuplicate={state.submitDuplicateWeeks}
        />
      )}
    </>
  );
}

function ProgramCanvasContent({
  program,
  exercises,
  categories,
  sessionTemplates = [],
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
  sequenceList,
  ...actions
}: Omit<ProgramCanvasShellProps, "sequences" | "createSequenceAction"> & {
  sequenceList: LibrarySequenceWithDetails[] | undefined;
}) {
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
  const state = useProgramCanvasState(
    program,
    exercises,
    actions,
    sessionTemplates,
    sequenceList,
  );
  const onSaveBlockAsTemplate = saveBlockAsTemplateHandler(
    state,
    !!actions.saveBlockAsTemplateAction,
  );
  const { headerCollapsed, setHeaderCollapsed, toggleHeaderCollapsed } =
    useProgramHeaderCollapse();

  const { pickers, onAddSelected } = useProgramLibraryShortcuts(
    state,
    headerCollapsed,
    setHeaderCollapsed,
    !!sequenceList,
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <DndContext
        sensors={state.dnd.sensors}
        collisionDetection={state.dnd.collisionDetection}
        onDragStart={state.dnd.handleDragStart}
        onDragMove={state.dnd.handleDragMove}
        onDragEnd={state.dnd.handleDragEnd}
        onDragCancel={state.dnd.handleDragCancel}>
        <DragIndicatorContext.Provider value={state.dnd.indicator}>
          <ProgramCanvasBody
            program={program}
            categories={categories}
            styles={styles}
            state={state}
            onSaveBlockAsTemplate={onSaveBlockAsTemplate}
            saveSessionAsTemplateEnabled={!!actions.saveSessionAsTemplateAction}
            createExerciseActions={createExerciseActions}
            pickers={pickers}
            onQuickAdd={onAddSelected}
            headerCollapsed={headerCollapsed}
            onToggleHeaderCollapsed={toggleHeaderCollapsed}
          />
        </DragIndicatorContext.Provider>
      </DndContext>

      <ProgramCanvasModals
        state={state}
        totalWeeks={program.weeks}
        exercises={exercises}
        styles={styles}
        unitTypes={unitTypes}
        createUnitTypeAction={createUnitTypeAction}
        profileId={profileId}
      />
    </div>
  );
}

export function ProgramCanvasShell({
  sequences,
  createSequenceAction,
  exercises: exerciseSeed,
  sessionTemplates: templateSeed = EMPTY_TEMPLATES,
  initialExercisePage,
  ...props
}: ProgramCanvasShellProps) {
  if (initialExercisePage) {
    primeLibraryPage(
      "exercises",
      { q: "", page: 1, size: TRAY_PAGE_SIZE },
      initialExercisePage,
    );
  }
  // Everything the page knows: the server's seed plus every row the tray
  // has paged in, so drops, previews and variant options always resolve.
  const exercises = useKnownLibraryRows("exercises", exerciseSeed);
  const sessionTemplates = useKnownLibraryRows("blocks", templateSeed);
  const knownSequences = useKnownLibraryRows(
    "sequences",
    sequences ?? EMPTY_SEQUENCES,
  );
  // Sequences only show where the page can actually place them.
  const sequenceList = props.addSequenceToBlockAction
    ? knownSequences
    : undefined;
  return (
    <SequenceSupportProvider
      value={sequenceSupportFor(
        sequenceList,
        exercises,
        props.categories,
        props.unitTypes,
        createSequenceAction,
      )}>
      <ProgramCanvasContent
        {...props}
        exercises={exercises}
        sessionTemplates={sessionTemplates}
        sequenceList={sequenceList}
      />
    </SequenceSupportProvider>
  );
}
