"use client";

import { cn } from "@/src/lib/cn";
import type { ExerciseCategoryRow, ExerciseWithDetails } from "@hooper/db";
import { AppLink } from "@hooper/shared/next";
import { useState, type ReactNode } from "react";
import { ExercisePreviewModal } from "../exercises/ExercisePreviewModal";
import { CreateExerciseButton } from "./CreateExerciseButton";
import { DraggableBlockTemplateRow } from "./dnd/DraggableBlockTemplateRow";
import { DraggableLibraryRow } from "./dnd/DraggableLibraryRow";
import { DraggableSequenceRow } from "./dnd/DraggableSequenceRow";
import type { CreateExerciseActions } from "./exerciseActionsProps";
import type { LibraryPicker } from "./library/libraryStore";
import {
  pickerBodyClass,
  PickerBusyBar,
  PickerCount,
  PickerPageJump,
  PickerStatus,
} from "./library/PickerChrome";
import type { EditorLibraryPickers } from "./library/useEditorLibraryPickers";
import { handleLibrarySearchKeyDown } from "./librarySearchKeyboardNav";
import { LibraryTabs, type LibraryTab } from "./LibraryTabs";
import type { useLibraryPanelState } from "./useLibraryPanelState";

type LibraryPanelState = ReturnType<typeof useLibraryPanelState>;

interface ProgramLibraryShelfProps extends CreateExerciseActions {
  categories: ExerciseCategoryRow[];
  libraryPanel: LibraryPanelState;
  pickers: EditorLibraryPickers;
  onQuickAdd: () => void;
}

const MANAGE: Record<LibraryTab, { href: string; label: string }> = {
  exercises: { href: "/exercises", label: "Manage Exercise Library →" },
  blocks: { href: "/blocks", label: "Manage Block Library →" },
  sequences: { href: "/sequences", label: "Manage Sequences →" },
};

const HINT: Record<LibraryTab, string> = {
  exercises: "Drag a card up into any block above to add it.",
  blocks: "Drag a card up into any session above to add it.",
  sequences: "Drag a card up into any block above to add a copy.",
};

/** The active tab's picker, its search, and its page setter. */
function activeTab(panel: LibraryPanelState, pickers: EditorLibraryPickers) {
  if (panel.tab === "sequences" && pickers.sequences) {
    return {
      picker: pickers.sequences as LibraryPicker<unknown>,
      search: panel.sequenceSearch,
      setSearch: panel.setSequenceSearch,
      inputId: panel.sequenceSearchInputId,
      setPage: pickers.setSequencePage,
      itemCount: pickers.sequences.rows.length,
    };
  }
  if (panel.tab === "blocks") {
    return {
      picker: pickers.blocks as LibraryPicker<unknown>,
      search: panel.blockSearch,
      setSearch: panel.setBlockSearch,
      inputId: panel.blockSearchInputId,
      setPage: pickers.setBlockPage,
      itemCount: pickers.blockTemplates.length,
    };
  }
  return {
    picker: pickers.exercises as LibraryPicker<unknown>,
    search: panel.exerciseSearch,
    setSearch: panel.setExerciseSearch,
    inputId: panel.exerciseSearchInputId,
    setPage: pickers.setExercisePage,
    itemCount: pickers.exercises.rows.length,
  };
}

function TraySidebar({
  tab,
  search,
  onSearch,
  onSearchKeyDown,
  inputId,
  categories,
  categoryId,
  onCategory,
}: {
  tab: LibraryTab;
  search: string;
  onSearch: (v: string) => void;
  onSearchKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  inputId: string;
  categories: ExerciseCategoryRow[];
  categoryId: string;
  onCategory: (v: string) => void;
}) {
  return (
    <div className="border-portal-border flex w-[220px] flex-shrink-0 flex-col gap-2 border-r p-3">
      <input
        id={inputId}
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        onKeyDown={onSearchKeyDown}
        placeholder={`Search ${tab}…`}
        className="border-portal-border bg-portal-bg text-portal-text1 focus:border-portal-orange h-8 w-full rounded-lg border px-2.5 text-xs outline-none"
      />
      {tab === "exercises" && (
        <select
          value={categoryId}
          onChange={(e) => onCategory(e.target.value)}
          className="border-portal-border bg-portal-bg text-portal-text1 h-8 w-full rounded-lg border px-2 text-xs">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <p className="text-portal-text3 mt-auto text-[11px] leading-relaxed">
        {HINT[tab]}
      </p>
      <AppLink
        href={MANAGE[tab].href}
        className="text-portal-orange text-[11px] font-semibold hover:underline">
        {MANAGE[tab].label}
      </AppLink>
    </div>
  );
}

function TileSkeletons() {
  return (
    <>
      {Array.from({ length: 14 }, (_, i) => (
        <div
          key={i}
          className="border-portal-border overflow-hidden rounded-lg border">
          <div className="bg-portal-border/60 h-[66px] animate-pulse" />
          <div className="p-2">
            <div className="bg-portal-border/60 h-2.5 w-4/5 animate-pulse rounded" />
            <div className="bg-portal-border/40 mt-1.5 h-2 w-2/5 animate-pulse rounded" />
          </div>
        </div>
      ))}
    </>
  );
}

function ExerciseTiles({
  pickers,
  selectedIndex,
  onOpen,
}: {
  pickers: EditorLibraryPickers;
  selectedIndex: number | null;
  onOpen: (exercise: ExerciseWithDetails) => void;
}) {
  return pickers.exercises.rows.map((ex, index) => (
    <DraggableLibraryRow
      key={ex.id}
      exercise={ex}
      variant="tile"
      onOpen={onOpen}
      isSelected={index === selectedIndex}
    />
  ));
}

function TrayGrid({
  tab,
  pickers,
  picker,
  selectedIndex,
  onClearSearch,
  onOpenExercise,
  createButton,
}: {
  tab: LibraryTab;
  pickers: EditorLibraryPickers;
  picker: LibraryPicker<unknown>;
  selectedIndex: number | null;
  onClearSearch: () => void;
  onOpenExercise: (exercise: ExerciseWithDetails) => void;
  createButton: ReactNode;
}) {
  const status = (
    <PickerStatus
      picker={picker}
      empty={
        tab === "exercises"
          ? "No exercises yet"
          : tab === "blocks"
            ? "No block templates yet"
            : "No sequences yet"
      }
      onClearSearch={onClearSearch}
    />
  );
  const showStatus = !!picker.error || (picker.data && !picker.rows.length);
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 gap-2.5 px-3.5">
      <PickerBusyBar picker={picker} />
      {showStatus ? (
        <div className="flex flex-1 items-center justify-center">{status}</div>
      ) : (
        <div
          className={cn(
            // One full row of cards and a quarter of the next on screen;
            // the second row scrolls into view.
            "grid min-w-0 flex-1 auto-rows-[112px] grid-cols-7 content-start gap-2.5 overflow-y-auto py-3.5",
            pickerBodyClass(picker),
          )}>
          {!picker.data ? (
            <TileSkeletons />
          ) : tab === "exercises" ? (
            <ExerciseTiles
              pickers={pickers}
              selectedIndex={selectedIndex}
              onOpen={onOpenExercise}
            />
          ) : tab === "blocks" ? (
            pickers.blockTemplates.map((b, index) => (
              <DraggableBlockTemplateRow
                key={b.dragId}
                dragId={b.dragId}
                name={b.name}
                exerciseCount={b.exerciseCount}
                blockCount={b.blockCount}
                variant="tile"
                isSelected={index === selectedIndex}
              />
            ))
          ) : (
            pickers.sequences?.rows.map((sequence, index) => (
              <DraggableSequenceRow
                key={sequence.id}
                sequence={sequence}
                variant="tile"
                isSelected={index === selectedIndex}
              />
            ))
          )}
        </div>
      )}
      {tab === "exercises" && createButton}
    </div>
  );
}

/** Tabs on the left; the count, page-jump pager and Collapse on the right. */
function TrayHeader({
  tab,
  libraryPanel,
  withSequences,
  picker,
  onPage,
}: {
  tab: LibraryTab;
  libraryPanel: LibraryPanelState;
  withSequences: boolean;
  picker: LibraryPicker<unknown>;
  onPage: (page: number) => void;
}) {
  return (
    <div className="border-portal-border flex h-[50px] w-full flex-shrink-0 items-center gap-3 border-t px-5">
      <LibraryTabs
        active={tab}
        onChange={(t) => {
          libraryPanel.setTab(t);
          libraryPanel.setOpen(true);
        }}
        className={withSequences ? "w-60 flex-shrink-0" : "w-40 flex-shrink-0"}
        withSequences={withSequences}
      />
      <div className="flex-1" />
      {libraryPanel.open && (
        <>
          <span className="text-[12.5px] text-[#5E585A] tabular-nums">
            <PickerCount picker={picker} />
          </span>
          <PickerPageJump picker={picker} onPage={onPage} />
          <span className="bg-portal-border h-5 w-px" />
        </>
      )}
      <button
        type="button"
        onClick={() => libraryPanel.setOpen(!libraryPanel.open)}
        className="text-portal-text3 text-xs font-semibold">
        {libraryPanel.open ? "Collapse" : "Expand"}
      </button>
    </div>
  );
}

/** The program editor's library tray: Exercises / Blocks / Sequences tabs,
 * the count and page-jump pager in the header bar, and a fixed 7 × 2 grid
 * of cards (14 per page) to drag into the week above. */
export function ProgramLibraryShelf({
  categories,
  styles,
  unitTypes,
  libraryPanel,
  pickers,
  onQuickAdd,
  ...exerciseActions
}: ProgramLibraryShelfProps) {
  const [previewExercise, setPreviewExercise] =
    useState<ExerciseWithDetails | null>(null);
  const [creating, setCreating] = useState(false);
  const tab: LibraryTab =
    libraryPanel.tab === "sequences" && !pickers.sequences
      ? "exercises"
      : libraryPanel.tab;
  const active = activeTab(libraryPanel, pickers);

  return (
    <div className="bg-portal-card flex-shrink-0">
      <TrayHeader
        tab={tab}
        libraryPanel={libraryPanel}
        withSequences={!!pickers.sequences}
        picker={active.picker}
        onPage={active.setPage}
      />
      {libraryPanel.open && (
        <div className="border-portal-border flex h-[168px] border-t">
          <TraySidebar
            tab={tab}
            search={active.search}
            onSearch={active.setSearch}
            onSearchKeyDown={(e) =>
              handleLibrarySearchKeyDown(e, {
                itemCount: active.itemCount,
                selectedIndex: libraryPanel.selectedIndex,
                onSelectedIndexChange: libraryPanel.setSelectedIndex,
                onQuickAdd,
              })
            }
            inputId={active.inputId}
            categories={categories}
            categoryId={libraryPanel.exerciseCategoryId}
            onCategory={libraryPanel.setExerciseCategoryId}
          />
          <TrayGrid
            tab={tab}
            pickers={pickers}
            picker={active.picker}
            selectedIndex={libraryPanel.selectedIndex}
            onClearSearch={() => active.setSearch("")}
            onOpenExercise={setPreviewExercise}
            createButton={
              <div className="flex w-[120px] flex-shrink-0 flex-col gap-2.5 py-3.5">
                <CreateExerciseButton
                  categories={categories}
                  styles={styles}
                  unitTypes={unitTypes}
                  {...exerciseActions}
                  onPendingChange={setCreating}
                  className="border-portal-border text-portal-text2 hover:bg-portal-orange-soft hover:text-portal-text1 flex flex-1 items-center justify-center rounded-lg border border-dashed px-2.5 text-center text-[11px] font-bold"
                />
                {creating && (
                  <div className="text-portal-text3 flex items-center justify-center gap-1.5 text-[11px] font-bold">
                    <span className="border-portal-text3 h-3 w-3 flex-shrink-0 animate-spin rounded-full border-2 border-t-transparent" />
                    Adding…
                  </div>
                )}
              </div>
            }
          />
        </div>
      )}
      {previewExercise && (
        <ExercisePreviewModal
          exercise={previewExercise}
          onClose={() => setPreviewExercise(null)}
        />
      )}
    </div>
  );
}
