"use client";

import { cn } from "@/src/lib/cn";
import type { ExerciseCategoryRow, ExerciseWithDetails } from "@hooper/db";
import { useEffect, useRef, useState } from "react";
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
  PickerPanelFooter,
  PickerSkeletonRows,
  PickerStatus,
} from "./library/PickerChrome";
import type { EditorLibraryPickers } from "./library/useEditorLibraryPickers";
import { handleLibrarySearchKeyDown } from "./librarySearchKeyboardNav";
import { LibraryTabs, type LibraryTab } from "./LibraryTabs";
import type { useLibraryPanelState } from "./useLibraryPanelState";

type LibraryPanelState = ReturnType<typeof useLibraryPanelState>;

interface SessionLibrarySidebarProps extends CreateExerciseActions {
  categories: ExerciseCategoryRow[];
  libraryPanel: LibraryPanelState;
  pickers: EditorLibraryPickers;
  onQuickAdd: () => void;
}

const TAB_COPY: Record<
  LibraryTab,
  { href: string; hint: string; empty: string }
> = {
  exercises: {
    href: "/exercises",
    hint: "Drag a card up to add it here.",
    empty: "No exercises yet",
  },
  blocks: {
    href: "/blocks",
    hint: "Drag a template up to add it here.",
    empty: "No block templates yet",
  },
  sequences: {
    href: "/sequences",
    hint: "Drag a sequence into a block to add a copy.",
    empty: "No sequences yet",
  },
};

function activeTab(panel: LibraryPanelState, pickers: EditorLibraryPickers) {
  if (panel.tab === "sequences" && pickers.sequences) {
    return {
      tab: "sequences" as const,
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
      tab: "blocks" as const,
      picker: pickers.blocks as LibraryPicker<unknown>,
      search: panel.blockSearch,
      setSearch: panel.setBlockSearch,
      inputId: panel.blockSearchInputId,
      setPage: pickers.setBlockPage,
      itemCount: pickers.blockTemplates.length,
    };
  }
  return {
    tab: "exercises" as const,
    picker: pickers.exercises as LibraryPicker<unknown>,
    search: panel.exerciseSearch,
    setSearch: panel.setExerciseSearch,
    inputId: panel.exerciseSearchInputId,
    setPage: pickers.setExercisePage,
    itemCount: pickers.exercises.rows.length,
  };
}

function PanelRows({
  tab,
  pickers,
  selectedIndex,
  onOpenExercise,
}: {
  tab: LibraryTab;
  pickers: EditorLibraryPickers;
  selectedIndex: number | null;
  onOpenExercise: (exercise: ExerciseWithDetails) => void;
}) {
  if (tab === "exercises") {
    return pickers.exercises.rows.map((ex, index) => (
      <DraggableLibraryRow
        key={ex.id}
        exercise={ex}
        onOpen={onOpenExercise}
        isSelected={index === selectedIndex}
      />
    ));
  }
  if (tab === "blocks") {
    return pickers.blockTemplates.map((b, index) => (
      <DraggableBlockTemplateRow
        key={b.dragId}
        dragId={b.dragId}
        name={b.name}
        exerciseCount={b.exerciseCount}
        blockCount={b.blockCount}
        isSelected={index === selectedIndex}
      />
    ));
  }
  return (pickers.sequences?.rows ?? []).map((sequence, index) => (
    <DraggableSequenceRow
      key={sequence.id}
      sequence={sequence}
      isSelected={index === selectedIndex}
    />
  ));
}

function CategorySelect({
  categories,
  value,
  onChange,
}: {
  categories: ExerciseCategoryRow[];
  value: string;
  onChange: (categoryId: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="border-portal-border bg-portal-bg text-portal-text1 h-8 w-full rounded-lg border px-2 text-xs">
      <option value="">All categories</option>
      {categories.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}

/** "+ Add new exercise" at the end of the list, with its saving note. */
function PanelCreateExercise({
  categories,
  ...actions
}: CreateExerciseActions & { categories: ExerciseCategoryRow[] }) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <CreateExerciseButton
        categories={categories}
        {...actions}
        onPendingChange={setCreating}
        className="border-portal-border text-portal-text2 hover:bg-portal-orange-soft hover:text-portal-text1 flex w-full items-center gap-2 border-b border-dashed px-3.5 py-2.5 text-left text-xs font-semibold"
      />
      {creating && (
        <div className="text-portal-text3 flex items-center gap-2 px-3.5 py-2.5 text-xs">
          <span className="border-portal-text3 h-3 w-3 flex-shrink-0 animate-spin rounded-full border-2 border-t-transparent" />
          Adding exercise…
        </div>
      )}
    </>
  );
}

/** The session / block editor's library panel: Exercises / Blocks /
 * Sequences tabs, search (and category for exercises), 25 rows a page, and
 * the compact page-jump pager with the count and library link below. */
export function SessionLibrarySidebar({
  categories,
  styles,
  unitTypes,
  libraryPanel,
  pickers,
  onQuickAdd,
  ...exerciseActions
}: SessionLibrarySidebarProps) {
  const [previewExercise, setPreviewExercise] =
    useState<ExerciseWithDetails | null>(null);
  const active = activeTab(libraryPanel, pickers);
  const { tab, picker } = active;
  const listRef = useRef<HTMLDivElement>(null);

  // A new page starts at the top of the list.
  const shownPage = picker.data?.page;
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [shownPage, tab]);

  return (
    <div className="border-portal-border bg-portal-card flex min-h-0 w-[300px] flex-shrink-0 flex-col border-r">
      <div className="border-portal-border relative flex flex-col gap-2 border-b px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <LibraryTabs
            active={tab}
            onChange={libraryPanel.setTab}
            className="flex-1"
            withSequences={!!pickers.sequences}
          />
          <span className="text-portal-text3 text-[11px] tabular-nums">
            {picker.data ? picker.total.toLocaleString() : ""}
          </span>
        </div>
        <input
          id={active.inputId}
          value={active.search}
          onChange={(e) => active.setSearch(e.target.value)}
          onKeyDown={(e) =>
            handleLibrarySearchKeyDown(e, {
              itemCount: active.itemCount,
              selectedIndex: libraryPanel.selectedIndex,
              onSelectedIndexChange: libraryPanel.setSelectedIndex,
              onQuickAdd,
            })
          }
          placeholder={`Search ${tab}…`}
          className="border-portal-border bg-portal-bg text-portal-text1 focus:border-portal-orange h-8 w-full rounded-lg border px-2.5 text-xs outline-none"
        />
        {tab === "exercises" && (
          <CategorySelect
            categories={categories}
            value={libraryPanel.exerciseCategoryId}
            onChange={libraryPanel.setExerciseCategoryId}
          />
        )}
        <PickerBusyBar picker={picker} />
      </div>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
        <PickerStatus
          picker={picker}
          empty={TAB_COPY[tab].empty}
          onClearSearch={() => active.setSearch("")}
        />
        {!picker.data && !picker.error && <PickerSkeletonRows />}
        {picker.data && !picker.error && (
          <div className={cn(pickerBodyClass(picker))}>
            <PanelRows
              tab={tab}
              pickers={pickers}
              selectedIndex={libraryPanel.selectedIndex}
              onOpenExercise={setPreviewExercise}
            />
          </div>
        )}
        {tab === "exercises" && (
          <PanelCreateExercise
            categories={categories}
            styles={styles}
            unitTypes={unitTypes}
            {...exerciseActions}
          />
        )}
      </div>
      <PickerPanelFooter
        picker={picker}
        onPage={active.setPage}
        manageHref={TAB_COPY[tab].href}
        hint={TAB_COPY[tab].hint}
      />
      {previewExercise && (
        <ExercisePreviewModal
          exercise={previewExercise}
          onClose={() => setPreviewExercise(null)}
        />
      )}
    </div>
  );
}
