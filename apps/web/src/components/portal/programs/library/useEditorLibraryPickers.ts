"use client";

import { useMemo } from "react";
import { libraryTemplates } from "../blockTemplateFilter";
import type { useLibraryPanelState } from "../useLibraryPanelState";
import { useLibraryPicker } from "./libraryStore";

type LibraryPanelState = ReturnType<typeof useLibraryPanelState>;

/**
 * The editor library's three paged pickers (exercises / blocks / sequences),
 * driven by the shared panel state (tab, searches, category). Only the
 * active tab's picker fetches. Their current page's rows are what the
 * panel or tray renders and what Shift+A / the arrow keys index into.
 */
export function useEditorLibraryPickers(
  panel: LibraryPanelState,
  {
    size,
    withSequences,
    excludeTemplateId,
  }: {
    /** 25 in the side panel, 14 (7×2) in the program tray. */
    size: number;
    withSequences: boolean;
    /** The block editor leaves out the template being edited. */
    excludeTemplateId?: string;
  },
) {
  const exercises = useLibraryPicker("exercises", {
    search: panel.exerciseSearch,
    category: panel.exerciseCategoryId,
    size,
    enabled: panel.tab === "exercises",
  });
  const blocks = useLibraryPicker("blocks", {
    search: panel.blockSearch,
    exclude: excludeTemplateId,
    size,
    enabled: panel.tab === "blocks",
  });
  const sequences = useLibraryPicker("sequences", {
    search: panel.sequenceSearch,
    size,
    enabled: withSequences && panel.tab === "sequences",
  });
  const blockTemplates = useMemo(
    () => libraryTemplates(blocks.rows, ""),
    [blocks.rows],
  );

  // A new page has new rows: the arrow-key selection starts over.
  function withSelectionReset(setPage: (page: number) => void) {
    return (page: number) => {
      setPage(page);
      panel.setSelectedIndex(null);
    };
  }

  return {
    exercises,
    blocks,
    sequences: withSequences ? sequences : undefined,
    blockTemplates,
    setExercisePage: withSelectionReset(exercises.setPage),
    setBlockPage: withSelectionReset(blocks.setPage),
    setSequencePage: withSelectionReset(sequences.setPage),
  };
}

export type EditorLibraryPickers = ReturnType<typeof useEditorLibraryPickers>;
