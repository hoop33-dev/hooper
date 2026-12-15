import { isBlockDone } from "@/src/hooks/useSessionPlayer";
import type { AthleteBlock } from "@hooper/api";
import { useEffect, useRef } from "react";

import type { SetRowState } from "../components/training/ExerciseSetsCard";

/**
 * Advances to the next block only when the block on screen *transitions* to
 * fully done while it's the active block — i.e. the athlete ticked its last
 * set (or "tick all"). Arriving on a block that's already complete — a
 * swipe, a tab tap, or the landing from a previous auto-advance — never
 * pushes the athlete forward. Un-ticking and re-ticking re-arms it naturally,
 * since that's another not-done → done transition on the same block.
 */
export function useBlockAutoAdvance(
  blocks: AthleteBlock[],
  blockIdx: number,
  setsByBlockExercise: Record<string, SetRowState[]>,
  onBlockIdxChange: (index: number) => void,
) {
  // What we last saw for the active block. A different block id here means
  // the athlete navigated, so that render only records the new baseline.
  const prev = useRef<{ blockId: string; done: boolean } | null>(null);
  const currentBlock = blocks[blockIdx];
  const currentBlockDone = currentBlock
    ? isBlockDone(currentBlock, setsByBlockExercise)
    : false;

  useEffect(() => {
    if (!currentBlock) return;
    const last = prev.current;
    prev.current = { blockId: currentBlock.id, done: currentBlockDone };
    if (!last || last.blockId !== currentBlock.id) return;
    if (last.done || !currentBlockDone) return;

    const nextIdx = blockIdx + 1;
    if (nextIdx >= blocks.length) return;
    onBlockIdxChange(nextIdx);
  }, [
    currentBlock,
    currentBlockDone,
    blockIdx,
    blocks.length,
    onBlockIdxChange,
  ]);
}
