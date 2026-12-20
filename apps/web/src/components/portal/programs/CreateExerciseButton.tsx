"use client";

import type { ExerciseOption } from "@/src/services/exercise.service";
import type {
  ExerciseCategoryRow,
  ExerciseStyleRow,
  ExerciseVideoSource,
  UnitTypeRow,
} from "@hooper/db";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  ExerciseModal,
  type ActionResult,
  type ExerciseFormData,
} from "../exercises/ExerciseModal";
import { invalidateLibrary, loadExerciseOptions } from "./library/libraryStore";

interface CreateExerciseButtonProps {
  categories: ExerciseCategoryRow[];
  styles: ExerciseStyleRow[];
  /** The "variant of" options. Omitted in the editors: loaded when the
   * modal opens, so the page never ships the whole library's names. */
  baseExercises?: ExerciseOption[];
  profileId: string;
  createExerciseAction: (data: ExerciseFormData) => Promise<ActionResult>;
  updateExerciseAction: (
    id: string,
    data: ExerciseFormData,
  ) => Promise<ActionResult>;
  updateExerciseVideoUrlAction: (
    id: string,
    videoUrl: string,
    videoSource: ExerciseVideoSource,
  ) => Promise<ActionResult>;
  replaceExercisePhotosAction: (
    id: string,
    photos: { storagePath: string; caption: string }[],
  ) => Promise<ActionResult>;
  createCategoryAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: ExerciseCategoryRow; error?: string }>;
  createStyleAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: ExerciseStyleRow; error?: string }>;
  unitTypes: UnitTypeRow[];
  createUnitTypeAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: UnitTypeRow; error?: string }>;
  className?: string;
  /** Fires whenever the post-save refresh starts/finishes, so the list this
   * button lives in can show a loading state until the new exercise
   * actually appears rather than going silent between "Saving…" and the
   * row showing up. */
  onPendingChange?: (pending: boolean) => void;
}

/** Lets a coach create a new exercise without leaving the program/session
 * editor — opens the same modal as the Exercise Library page, then
 * refreshes so the new exercise appears in the picker right away. */
export function CreateExerciseButton({
  categories,
  styles,
  baseExercises,
  profileId,
  createExerciseAction,
  updateExerciseAction,
  updateExerciseVideoUrlAction,
  replaceExercisePhotosAction,
  createCategoryAction,
  createStyleAction,
  unitTypes,
  createUnitTypeAction,
  className,
  onPendingChange,
}: CreateExerciseButtonProps) {
  const [open, setOpen] = useState(false);
  const [loadedOptions, setLoadedOptions] = useState<ExerciseOption[]>([]);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    onPendingChange?.(isPending);
  }, [isPending, onPendingChange]);

  function handleOpen() {
    setOpen(true);
    if (!baseExercises) void loadOptions();
  }

  async function loadOptions() {
    try {
      setLoadedOptions(await loadExerciseOptions());
    } catch {
      setLoadedOptions([]);
    }
  }

  function handleSaved() {
    setOpen(false);
    // The editors' paged pickers refetch so the new exercise shows up.
    invalidateLibrary("exercises");
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={
          className ??
          "border-portal-border text-portal-text2 hover:bg-portal-bg hover:text-portal-text1 h-8 w-full flex-shrink-0 rounded-lg border border-dashed text-xs font-semibold"
        }>
        + Add new exercise
      </button>
      {open && (
        <ExerciseModal
          mode="create"
          categories={categories}
          styles={styles}
          unitTypes={unitTypes}
          baseExercises={baseExercises ?? loadedOptions}
          profileId={profileId}
          onSave={handleSaved}
          onClose={() => setOpen(false)}
          createAction={createExerciseAction}
          updateAction={updateExerciseAction}
          updateVideoUrlAction={updateExerciseVideoUrlAction}
          replacePhotosAction={replaceExercisePhotosAction}
          createCategoryAction={createCategoryAction}
          createStyleAction={createStyleAction}
          createUnitTypeAction={createUnitTypeAction}
        />
      )}
    </>
  );
}
