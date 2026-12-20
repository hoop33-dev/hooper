"use client";

import type {
  AddSequenceToBlockInput,
  BlockExerciseWithMeasurements,
  LinkScope,
  MeasurementInput,
  PlacedBlockSequence,
  SequenceUpdateInput,
  UpdateBlockExerciseInput,
  UpdateBlockInput,
} from "@/src/services/block.service";
import type {
  BlockExerciseWithDetails,
  BlockRow,
  BlockWithExercises,
  EnteredBy,
  ExerciseWithDetails,
  LibrarySequenceWithDetails,
  PlacedSequence,
} from "@hooper/db";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useToast } from "../ui/Toast";
import type { BlockExerciseUpdateData } from "./BlockExerciseMeasurementModal";
import {
  patchBlock,
  patchExercise,
  removeBlock,
  removeExercise,
} from "./blocksState";
import { parseLibraryTemplateDragId } from "./blockTemplateFilter";
import { createPendingSequence, isPending } from "./dnd/pendingRows";
import { invalidateLibrary } from "./library/libraryStore";
import type { SupersetExercisePayload } from "./SupersetRoundsModal";

type ActionResult<T = undefined> = { ok: boolean; error?: string; data?: T };

function reportError(
  showError: (message: string) => void,
  result: { ok: boolean; error?: string },
) {
  if (!result.ok) showError(result.error ?? "Something went wrong.");
}

async function runAddExerciseToBlock(
  blockId: string,
  exerciseId: string,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "addExerciseToBlockAction" | "exercisesById"
  > & { showError: (message: string) => void },
) {
  const exercise = ctx.exercisesById?.get(exerciseId);
  if (!ctx.addExerciseToBlockAction || !exercise) return;
  const result = await ctx.addExerciseToBlockAction({
    block_id: blockId,
    exercise_id: exerciseId,
  });
  if (!result.ok || !result.data) {
    reportError(ctx.showError, result);
    return;
  }
  const newRow = {
    ...result.data,
    exercise,
    sequence: null,
    setVariants: {},
    setStyles: {},
  };
  ctx.setBlocks(
    ctx.blocks.map((b) =>
      b.id === blockId ? { ...b, exercises: [...b.exercises, newRow] } : b,
    ),
  );
}

/** Places a copy of a library sequence (or a blank one) at the end of a
 * block. A blank one opens straight into the editor. */
async function runAddSequenceToBlock(
  blockId: string,
  sequenceId: string | undefined,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "addSequenceToBlockAction" | "sequencesById"
  > & {
    getBlocks: () => BlockWithExercises[];
    showError: (message: string) => void;
    onAdded: (
      row: BlockExerciseWithDetails,
      block?: BlockWithExercises,
    ) => void;
  },
) {
  if (!ctx.addSequenceToBlockAction) return;
  const source = sequenceId ? ctx.sequencesById?.get(sequenceId) : undefined;
  // A dimmed placeholder while the copy is made, so the click isn't silent.
  const pending = source
    ? createPendingSequence(blockId, source)
    : createPendingSequence(blockId, blankLibrarySequence());
  const withRow = (row: BlockExerciseWithDetails) =>
    ctx.getBlocks().map((b) =>
      b.id === blockId
        ? {
            ...b,
            exercises: [...b.exercises.filter((e) => e.id !== pending.id), row],
          }
        : b,
    );
  ctx.setBlocks(withRow(pending));

  const result = await ctx.addSequenceToBlockAction({
    block_id: blockId,
    sequence_id: sequenceId,
  });
  if (!result.ok || !result.data) {
    ctx.setBlocks(removeExercise(ctx.getBlocks(), pending.id));
    reportError(ctx.showError, result);
    return;
  }
  const newRow: BlockExerciseWithDetails = {
    ...result.data,
    exercise: null,
    setVariants: {},
    setStyles: {},
  };
  ctx.setBlocks(withRow(newRow));
  if (!sequenceId)
    ctx.onAdded(
      newRow,
      ctx.getBlocks().find((b) => b.id === blockId),
    );
}

/** The shape of a blank sequence, for its placeholder row. Matches what
 * block.service.ts's resolveSequenceSource creates. */
function blankLibrarySequence(): LibrarySequenceWithDetails {
  const blankStep = (position: number) => ({
    id: `blank-${position}`,
    position,
    label: `Step ${position + 1}`,
    category_id: null,
    picks: {},
  });
  return {
    id: "",
    name: "Untitled sequence",
    description: null,
    sets: 3,
    created_by: "",
    created_at: "",
    updated_at: "",
    steps: [blankStep(0), blankStep(1)],
    measurements: [],
  };
}

/** What the sequence editor modal saves for a placement. `placed` is the
 * resolved shape for patching local state before the server answers. */
export type BlockSequenceSaveData = {
  sets: number;
  measurements: MeasurementInput;
  sequence: SequenceUpdateInput;
  placed: PlacedSequence;
};

async function runSaveSequence(
  data: BlockSequenceSaveData,
  scope: LinkScope | undefined,
  editing: BlockExerciseWithDetails | null,
  ctx: Pick<
    UseBlockActionsOptions,
    "setBlocks" | "updateBlockExerciseAction"
  > & {
    getBlocks: () => BlockWithExercises[];
    showError: (message: string) => void;
    onSaved: () => void;
  },
) {
  if (!editing) return;
  ctx.setBlocks(
    patchExercise(ctx.getBlocks(), editing.id, {
      sets: data.sets,
      measurements: toOptimisticMeasurements(editing.id, data.measurements),
      sequence_name: data.sequence.name,
      sequence_description: data.sequence.description ?? null,
      sequence: data.placed,
    }),
  );
  ctx.onSaved();
  const result = await ctx.updateBlockExerciseAction(
    editing.id,
    {
      sets: data.sets,
      measurements: data.measurements,
      sequence: data.sequence,
    },
    scope,
  );
  if (result.ok && result.data) {
    ctx.setBlocks(patchExercise(ctx.getBlocks(), editing.id, result.data));
  } else {
    ctx.setBlocks(patchExercise(ctx.getBlocks(), editing.id, editing));
    reportError(ctx.showError, result);
  }
}

async function runAddBlock(
  sessionId: string,
  name: string,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "createBlockAction"
  > & {
    showError: (message: string) => void;
  },
) {
  const result = await ctx.createBlockAction(sessionId, name);
  if (result.ok && result.data) {
    ctx.setBlocks([...ctx.blocks, { ...result.data, exercises: [] }]);
  } else {
    reportError(ctx.showError, result);
  }
}

/** Adds a Block Library template as a whole new block (or set of blocks, for
 * a multi-block template) — backs the Shift+A "quick add" shortcut on the
 * Blocks tab. Deliberately doesn't reuse the drag-drop handlers in
 * useBlockExerciseDnd.ts (handleBlockTemplateDrop/handleSessionTemplateDrop),
 * which are private and entangled with a live dnd-kit `Over` target; this is
 * a plain call to the same underlying actions, modeled on runAddBlock. */
async function runAddBlockFromTemplate(
  sessionId: string,
  dragId: string,
  ctx: Pick<
    UseBlockActionsOptions,
    | "blocks"
    | "setBlocks"
    | "createBlockFromTemplateAction"
    | "createBlocksFromSessionTemplateAction"
  > & { showError: (message: string) => void },
) {
  const parsed = parseLibraryTemplateDragId(dragId);
  if (!parsed) return;

  if (parsed.kind === "block-template") {
    if (!ctx.createBlockFromTemplateAction) return;
    const result = await ctx.createBlockFromTemplateAction({
      session_id: sessionId,
      block_template_id: parsed.id,
    });
    if (result.ok && result.data) ctx.setBlocks([...ctx.blocks, result.data]);
    else reportError(ctx.showError, result);
    return;
  }

  if (!ctx.createBlocksFromSessionTemplateAction) return;
  const result = await ctx.createBlocksFromSessionTemplateAction({
    session_id: sessionId,
    session_template_id: parsed.id,
  });
  if (result.ok && result.data) ctx.setBlocks([...ctx.blocks, ...result.data]);
  else reportError(ctx.showError, result);
}

async function runRenameBlock(
  blockId: string,
  name: string,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "updateBlockAction"
  > & {
    showError: (message: string) => void;
  },
) {
  const result = await ctx.updateBlockAction(blockId, { name });
  // color is server-derived from the new name, so patch from the returned
  // row rather than assuming only `name` changed.
  if (result.ok && result.data) {
    ctx.setBlocks(patchBlock(ctx.blocks, blockId, result.data));
  } else {
    reportError(ctx.showError, result);
  }
}

/** Turns a block into (or out of) a superset, or changes its round count.
 * A `sets` change cascades server-side to every exercise in the block (see
 * cascadeSupersetSets in block.service.ts) — that resize can't be reflected
 * in local state without re-fetching each exercise's measurements, so a
 * router refresh follows it instead of an optimistic patch. */
async function runUpdateBlockSettings(
  blockId: string,
  patch: Omit<UpdateBlockInput, "name">,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "updateBlockAction"
  > & {
    showError: (message: string) => void;
    refresh: () => void;
  },
) {
  const result = await ctx.updateBlockAction(blockId, patch);
  if (result.ok && result.data) {
    ctx.setBlocks(patchBlock(ctx.blocks, blockId, result.data));
    if (patch.sets !== undefined) ctx.refresh();
  } else {
    reportError(ctx.showError, result);
  }
}

/** The block a given exercise placement belongs to, or undefined if it
 * isn't in any of the currently-loaded blocks. */
function findParentBlock(
  blocks: BlockWithExercises[],
  blockExerciseId: string,
): BlockWithExercises | undefined {
  return blocks.find((b) => b.exercises.some((e) => e.id === blockExerciseId));
}

/** The measurements a specific exercise row currently has, or undefined if
 * it isn't in any of the currently-loaded blocks — used to recover a
 * superset save's pre-edit values for exercises whose optimistic guess
 * needs rolling back after a later exercise in the same batch fails. */
export function findExerciseMeasurements(
  blocks: BlockWithExercises[],
  exerciseRowId: string,
): BlockExerciseWithDetails["measurements"] | undefined {
  for (const b of blocks) {
    const row = b.exercises.find((e) => e.id === exerciseRowId);
    if (row) return row.measurements;
  }
  return undefined;
}

/** Flattens the modal's per-set edit payload back into the flat per-set
 * measurement rows a placement carries — the shape needed to patch local
 * state optimistically, ahead of the server's own flattened response.
 * `created_at`/`updated_at` are placeholders; they're overwritten the moment
 * the real (server-confirmed) row swaps in. */
function toOptimisticMeasurements(
  blockExerciseId: string,
  measurements: MeasurementInput,
): BlockExerciseWithDetails["measurements"] {
  const now = new Date().toISOString();
  return measurements.flatMap((set, set_index) =>
    set.slots.map((slot, position) => ({
      block_exercise_id: blockExerciseId,
      position,
      set_index,
      unit_type: slot.unit_type,
      value: slot.value ?? null,
      value_entered_by: slot.value_entered_by ?? ("coach" as EnteredBy),
      value_unit: slot.value_unit ?? null,
      created_at: now,
      updated_at: now,
    })),
  );
}

/** Patches local state and closes the modal immediately with the predicted
 * result, rather than waiting on the round trip — mirrors the optimistic
 * insert pattern in useBlockExerciseDnd.ts, just for an edit instead of a
 * placement. Rolls back to the pre-edit blocks on failure. */
export async function runSaveExerciseMeasurement(
  data: BlockExerciseUpdateData,
  scope: LinkScope | undefined,
  editingExercise: BlockExerciseWithDetails | null,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "updateBlockExerciseAction"
  > & {
    getBlocks: () => BlockWithExercises[];
    showError: (message: string) => void;
    onSaved: () => void;
  },
) {
  if (!editingExercise) return;
  ctx.setBlocks(
    patchExercise(ctx.blocks, editingExercise.id, {
      sets: data.sets,
      measurements: toOptimisticMeasurements(
        editingExercise.id,
        data.measurements,
      ),
      ...(data.notes !== undefined && { notes: data.notes }),
      ...(data.resolvedSetVariants && {
        setVariants: data.resolvedSetVariants,
      }),
      ...(data.resolvedSetStyles && { setStyles: data.resolvedSetStyles }),
    }),
  );
  ctx.onSaved();

  const result = await ctx.updateBlockExerciseAction(
    editingExercise.id,
    data,
    scope,
  );
  if (result.ok && result.data) {
    // Patch against the latest blocks, not the pre-edit snapshot — the modal
    // closed before this awaited, so the coach may have made other changes
    // in the meantime that would otherwise be discarded here.
    ctx.setBlocks(
      patchExercise(ctx.getBlocks(), editingExercise.id, result.data),
    );
  } else {
    // Roll back only this row to its pre-save state, not the whole array,
    // so any unrelated edits made while this save was in flight survive.
    ctx.setBlocks(
      patchExercise(ctx.getBlocks(), editingExercise.id, editingExercise),
    );
    reportError(ctx.showError, result);
  }
}

/** Saves every exercise's measurements in a superset block one placement at
 * a time — there's no batched endpoint, but a superset is a handful of
 * exercises at most, so N sequential saves is simple and fast enough.
 * Patches every exercise's predicted values in immediately and closes the
 * modal, then reconciles (or rolls every exercise back) as the sequential
 * saves land. When `rounds` differs from the block's current round count
 * (the Rounds stepper was used), persists that first — block.service.ts's
 * updateBlock already cascades the resize to every exercise in the block,
 * though the per-exercise saves below immediately supersede that resize
 * with the coach's own fully-edited configs anyway. Sequence rows aren't in
 * `perExercise` (they edit in their own modal), so their server-side resize
 * only reaches local state through a router refresh once the saves land. */
export async function runSaveSupersetMeasurements(
  block: BlockWithExercises,
  rounds: number,
  perExercise: SupersetExercisePayload[],
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "updateBlockExerciseAction" | "updateBlockAction"
  > & {
    getBlocks: () => BlockWithExercises[];
    showError: (message: string) => void;
    onSaved: () => void;
    refresh: () => void;
  },
) {
  // Snapshot each exercise's pre-edit measurements up front, purely so a
  // later failure can restore an individual row's optimistic guess — the
  // setBlocks calls below always apply against ctx.getBlocks() (the latest
  // state), not this snapshot, so concurrent edits made elsewhere survive.
  const originalMeasurementsById = new Map(
    perExercise.map(({ id }) => [id, findExerciseMeasurements(ctx.blocks, id)]),
  );
  const optimistic = perExercise.reduce(
    (blocks, { id, measurements, resolvedSetVariants, resolvedSetStyles }) =>
      patchExercise(blocks, id, {
        sets: rounds,
        measurements: toOptimisticMeasurements(id, measurements),
        ...(resolvedSetVariants && { setVariants: resolvedSetVariants }),
        ...(resolvedSetStyles && { setStyles: resolvedSetStyles }),
      }),
    ctx.blocks,
  );
  ctx.setBlocks(optimistic);
  ctx.onSaved();

  let resizedSequences = false;
  if (rounds !== (block.sets ?? 1)) {
    const blockResult = await ctx.updateBlockAction(block.id, { sets: rounds });
    if (blockResult.ok && blockResult.data) {
      ctx.setBlocks(patchBlock(ctx.getBlocks(), block.id, blockResult.data));
      resizedSequences = block.exercises.some((be) => be.sequence);
    } else {
      reportError(ctx.showError, blockResult);
    }
  }

  await saveSupersetExercises(perExercise, originalMeasurementsById, ctx);
  if (resizedSequences) ctx.refresh();
}

/** The per-exercise half of runSaveSupersetMeasurements: saves each one in
 * order, stopping (and rolling back the rest) at the first failure. */
async function saveSupersetExercises(
  perExercise: SupersetExercisePayload[],
  originalMeasurementsById: Map<
    string,
    ReturnType<typeof findExerciseMeasurements>
  >,
  ctx: Pick<
    UseBlockActionsOptions,
    "setBlocks" | "updateBlockExerciseAction"
  > & {
    getBlocks: () => BlockWithExercises[];
    showError: (message: string) => void;
  },
) {
  for (let i = 0; i < perExercise.length; i++) {
    const p = perExercise[i]!;
    // Only forward keys the payload actually set — block.service.ts's
    // buildBlockExercisePatch distinguishes an explicit `style_id: null`
    // from an omitted field via `"style_id" in input`, so spreading in an
    // `undefined` value here (instead of omitting the key) would wrongly
    // clear a sibling exercise's style it was never meant to touch.
    const result = await ctx.updateBlockExerciseAction(p.id, {
      measurements: p.measurements,
      ...(p.exercise_id !== undefined && { exercise_id: p.exercise_id }),
      ...("style_id" in p && { style_id: p.style_id }),
      ...(p.set_variants !== undefined && { set_variants: p.set_variants }),
      ...(p.set_styles !== undefined && { set_styles: p.set_styles }),
    });
    if (!result.ok || !result.data) {
      // Roll back only the exercises that never got a server-confirmed
      // result — this one, and any later in the loop that were never even
      // attempted. Exercises earlier in the loop that already succeeded
      // keep their confirmed data, and any unrelated edits made elsewhere
      // during the in-flight window are untouched.
      const unconfirmed = perExercise.slice(i);
      ctx.setBlocks(
        unconfirmed.reduce((blocks, up) => {
          const original = originalMeasurementsById.get(up.id);
          return original === undefined
            ? blocks
            : patchExercise(blocks, up.id, { measurements: original });
        }, ctx.getBlocks()),
      );
      reportError(ctx.showError, result);
      return;
    }
    ctx.setBlocks(patchExercise(ctx.getBlocks(), p.id, result.data));
  }
}

async function runDeleteBlock(
  blockId: string,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "deleteBlockAction"
  > & {
    showError: (message: string) => void;
  },
) {
  const result = await ctx.deleteBlockAction(blockId);
  if (result.ok) ctx.setBlocks(removeBlock(ctx.blocks, blockId));
  else reportError(ctx.showError, result);
}

async function runRemoveExerciseFromBlock(
  exerciseRowId: string,
  ctx: Pick<
    UseBlockActionsOptions,
    "blocks" | "setBlocks" | "removeExerciseFromBlockAction"
  > & { showError: (message: string) => void },
) {
  const result = await ctx.removeExerciseFromBlockAction(exerciseRowId);
  if (result.ok) ctx.setBlocks(removeExercise(ctx.blocks, exerciseRowId));
  else reportError(ctx.showError, result);
}

async function runSaveBlockAsTemplate(
  name: string,
  block: BlockWithExercises | null,
  saveBlockAsTemplateAction: UseBlockActionsOptions["saveBlockAsTemplateAction"],
  onDone: () => void,
  showError: (message: string) => void,
  showSuccess: (message: string) => void,
) {
  if (!block || !saveBlockAsTemplateAction) return;
  const result = await saveBlockAsTemplateAction(block.id, name);
  if (result.ok) {
    invalidateLibrary("blocks");
    showSuccess(`Saved "${name}" to the Block Library.`);
    onDone();
  } else {
    reportError(showError, result);
  }
}

/** Saving the sequence being edited, and adding one to a block. A plain
 * closure factory (no hooks) to keep useBlockActions short. */
function sequenceActions(
  options: UseBlockActionsOptions,
  ctx: Omit<Parameters<typeof runSaveSequence>[3], "onSaved"> &
    Omit<Parameters<typeof runAddSequenceToBlock>[2], "onAdded">,
  editingExercise: BlockExerciseWithDetails | null,
  editor: {
    closeEditor: () => void;
    openEditor: (
      row: BlockExerciseWithDetails,
      block?: BlockWithExercises,
    ) => void;
  },
) {
  return {
    saveSequence: (data: BlockSequenceSaveData, scope?: LinkScope) =>
      runSaveSequence(data, scope, editingExercise, {
        ...ctx,
        onSaved: editor.closeEditor,
      }),
    addSequenceToBlock: options.addSequenceToBlockAction
      ? (blockId: string, sequenceId?: string) =>
          runAddSequenceToBlock(blockId, sequenceId, {
            ...ctx,
            onAdded: editor.openEditor,
          })
      : undefined,
  };
}

export interface UseBlockActionsOptions {
  blocks: BlockWithExercises[];
  setBlocks: (blocks: BlockWithExercises[]) => void;
  createBlockAction: (
    sessionId: string,
    name: string,
  ) => Promise<ActionResult<BlockRow>>;
  updateBlockAction: (
    id: string,
    data: UpdateBlockInput,
  ) => Promise<ActionResult<BlockRow>>;
  deleteBlockAction: (id: string) => Promise<ActionResult>;
  updateBlockExerciseAction: (
    id: string,
    data: UpdateBlockExerciseInput,
    scope?: LinkScope,
  ) => Promise<ActionResult<BlockExerciseWithMeasurements>>;
  removeExerciseFromBlockAction: (id: string) => Promise<ActionResult>;
  /** Only needed to power the block header's "+ Add" exercise picker. */
  addExerciseToBlockAction?: (input: {
    block_id: string;
    exercise_id: string;
  }) => Promise<ActionResult<BlockExerciseWithMeasurements>>;
  /** Only needed to power the block header's "Save as template" button. */
  saveBlockAsTemplateAction?: (
    blockId: string,
    name: string,
  ) => Promise<ActionResult>;
  /** Only needed to power the Shift+A "quick add" shortcut on the Blocks
   * tab, for a single-block template. */
  createBlockFromTemplateAction?: (input: {
    session_id: string;
    block_template_id: string;
  }) => Promise<ActionResult<BlockWithExercises>>;
  /** Only needed to power the Shift+A "quick add" shortcut on the Blocks
   * tab, for a multi-block template. */
  createBlocksFromSessionTemplateAction?: (input: {
    session_id: string;
    session_template_id: string;
  }) => Promise<ActionResult<BlockWithExercises[]>>;
  exercisesById?: Map<string, ExerciseWithDetails>;
  /** Only needed to power adding sequences to a block. */
  addSequenceToBlockAction?: (
    input: AddSequenceToBlockInput,
  ) => Promise<ActionResult<PlacedBlockSequence>>;
  sequencesById?: Map<string, LibrarySequenceWithDetails>;
}

/** Which editor a placement opens in. A sequence always gets its own
 * modal, pinned to the round count when it sits in a superset; any other
 * placement in a superset opens the shared rounds editor. */
function editorTargetFor(
  blockExercise: BlockExerciseWithDetails,
  parent: BlockWithExercises | undefined,
): "superset" | { rounds: number | undefined } {
  if (blockExercise.sequence) {
    return {
      rounds: parent?.is_superset
        ? (parent.sets ?? blockExercise.sets)
        : undefined,
    };
  }
  return parent?.is_superset ? "superset" : { rounds: undefined };
}

export function useBlockActions(options: UseBlockActionsOptions) {
  const [editingExercise, setEditingExercise] =
    useState<BlockExerciseWithDetails | null>(null);
  const [editingSupersetBlock, setEditingSupersetBlock] =
    useState<BlockWithExercises | null>(null);
  const [savingAsTemplateBlock, setSavingAsTemplateBlock] =
    useState<BlockWithExercises | null>(null);
  // Rounds a sequence in a superset is pinned to while editing.
  const [editingSequenceRounds, setEditingSequenceRounds] = useState<number>();
  const { showError, showSuccess } = useToast();
  const router = useRouter();

  // ctx (and the async save functions it's handed to) is rebuilt fresh every
  // render, but a save's continuation after an await keeps running against
  // the ctx it captured at call time — if the coach edits something else
  // while the save is in flight, that render's options.blocks is stale by
  // the time the continuation resolves. Mirroring it into a ref lets those
  // continuations read the latest blocks instead of clobbering concurrent
  // edits with a stale snapshot.
  const blocksRef = useRef(options.blocks);
  blocksRef.current = options.blocks;

  const ctx = {
    ...options,
    showError,
    refresh: () => router.refresh(),
    getBlocks: () => blocksRef.current,
  };

  // A superset block edits all of its exercises together (shared rounds), so
  // opening any one of its placements opens the block-level editor instead
  // of the usual single-exercise one. Used both for a direct click on a row
  // and as the dnd flow's first onExercisePlaced call (with the optimistic
  // pending row, right after a drop) — both should unconditionally open.
  // `parentBlock`, when passed, is the block the placement landed in as of
  // the drop itself — preferred over the options.blocks lookup below, which
  // can be a render behind for a pending row that was only just placed.
  function openExerciseEditor(
    blockExercise: BlockExerciseWithDetails,
    parentBlock?: BlockWithExercises,
  ) {
    const resolved =
      parentBlock ?? findParentBlock(options.blocks, blockExercise.id);
    const target = editorTargetFor(blockExercise, resolved);
    if (target === "superset") setEditingSupersetBlock(resolved ?? null);
    else {
      setEditingSequenceRounds(target.rounds);
      setEditingExercise(blockExercise);
    }
  }

  // The dnd flow's second onExercisePlaced call, once the real row resolves.
  // Only swaps the editor's target when it's still showing the matching
  // pending placeholder — if the coach has since closed the modal or opened
  // something else, this is a no-op rather than stealing focus back.
  // Matches on exercise_id alone: block_id isn't a valid match key here,
  // since a drop that creates a new block carries a temporary block_id on
  // the pending row but the real server block_id on the resolved row.
  function reconcileEditingExercise(blockExercise: BlockExerciseWithDetails) {
    setEditingExercise((prev) =>
      prev && isPending(prev) && prev.exercise_id === blockExercise.exercise_id
        ? blockExercise
        : prev,
    );
  }

  return {
    editingExercise,
    openExerciseEditor,
    reconcileEditingExercise,
    closeExerciseEditor: () => setEditingExercise(null),
    editingSupersetBlock,
    closeSupersetEditor: () => setEditingSupersetBlock(null),
    addBlock: (sessionId: string, name: string) =>
      runAddBlock(sessionId, name, ctx),
    addBlockFromTemplate: (sessionId: string, dragId: string) =>
      runAddBlockFromTemplate(sessionId, dragId, ctx),
    renameBlock: (blockId: string, name: string) =>
      runRenameBlock(blockId, name, ctx),
    updateBlockSettings: (
      blockId: string,
      patch: Omit<UpdateBlockInput, "name">,
    ) => runUpdateBlockSettings(blockId, patch, ctx),
    deleteBlockById: (blockId: string) => runDeleteBlock(blockId, ctx),
    saveExerciseMeasurement: (
      data: BlockExerciseUpdateData,
      scope?: LinkScope,
    ) =>
      runSaveExerciseMeasurement(data, scope, editingExercise, {
        ...ctx,
        onSaved: () => setEditingExercise(null),
      }),
    saveSupersetMeasurements: (
      rounds: number,
      perExercise: SupersetExercisePayload[],
    ) =>
      editingSupersetBlock
        ? runSaveSupersetMeasurements(
            editingSupersetBlock,
            rounds,
            perExercise,
            { ...ctx, onSaved: () => setEditingSupersetBlock(null) },
          )
        : Promise.resolve(),
    editingSequenceRounds,
    ...sequenceActions(options, ctx, editingExercise, {
      closeEditor: () => setEditingExercise(null),
      openEditor: openExerciseEditor,
    }),
    removeExerciseById: (exerciseRowId: string) =>
      runRemoveExerciseFromBlock(exerciseRowId, ctx),
    addExerciseToBlock: (blockId: string, exerciseId: string) =>
      runAddExerciseToBlock(blockId, exerciseId, ctx),
    savingAsTemplateBlock,
    openSaveBlockAsTemplate: setSavingAsTemplateBlock,
    closeSaveBlockAsTemplate: () => setSavingAsTemplateBlock(null),
    submitSaveBlockAsTemplate: (name: string) =>
      runSaveBlockAsTemplate(
        name,
        savingAsTemplateBlock,
        options.saveBlockAsTemplateAction,
        () => setSavingAsTemplateBlock(null),
        showError,
        showSuccess,
      ),
  };
}
