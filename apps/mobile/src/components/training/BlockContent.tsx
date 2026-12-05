import { useBlockAutoAdvance } from "@/src/hooks/useBlockAutoAdvance";
import { useBlockPager } from "@/src/hooks/useBlockPager";
import type { AthleteBlock } from "@hooper/api";
import { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { type SharedValue } from "react-native-reanimated";

import { BlockPage } from "./BlockPage";
import type { GroupSetTarget, SetRowState } from "./ExerciseSetsCard";

type BlockContentProps = {
  blocks: AthleteBlock[];
  blockIdx: number;
  setsByBlockExercise: Record<string, SetRowState[]>;
  onValueChange: (
    blockExerciseId: string,
    setIndex: number,
    position: number,
    value: number,
  ) => void;
  onApplyForward: (
    blockExerciseId: string,
    position: number,
    value: number,
    targetSetIndices: number[],
  ) => void;
  onSetDone: (blockExerciseId: string, setIndex: number) => void;
  onSetManyDone: (targets: GroupSetTarget[], done: boolean) => void;
  onBlockIdxChange: (index: number) => void;
  /** Live pixel scroll offset of this pager — read by BlockTabs to move its
   * indicator and highlight the active tab continuously as the user swipes. */
  scrollX: SharedValue<number>;
};

/** How far from the block in view each mount stage reaches. */
const MOUNT_REACH = [0, 1, Infinity];

/** 0 on the first render, then one step per frame up to `last`. */
function useMountStage(last: number): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (stage >= last) return;
    const frame = requestAnimationFrame(() => setStage((s) => s + 1));
    return () => cancelAnimationFrame(frame);
  }, [stage, last]);
  return stage;
}

export function BlockContent({
  blocks,
  blockIdx,
  setsByBlockExercise,
  onValueChange,
  onApplyForward,
  onSetDone,
  onSetManyDone,
  onBlockIdxChange,
  scrollX,
}: BlockContentProps) {
  const { width: pageWidth } = useWindowDimensions();
  const {
    scrollRef,
    initialContentOffset,
    onScroll,
    onScrollBeginDrag,
    onScrollEndDrag,
    onMomentumScrollBegin,
    onMomentumScrollEnd,
  } = useBlockPager({
    blockCount: blocks.length,
    blockIdx,
    pageWidth,
    onBlockIdxChange,
    scrollX,
  });

  useBlockAutoAdvance(blocks, blockIdx, setsByBlockExercise, onBlockIdxChange);

  // Building every block's cards and set rows up front held the player on
  // its skeleton until all of them had rendered. Mount in stages instead:
  // the block in view first, its neighbours a frame later (so a swipe either
  // way has content), then the rest.
  const stage = useMountStage(2);

  return (
    <Animated.ScrollView
      ref={scrollRef}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onScrollBeginDrag={onScrollBeginDrag}
      onScrollEndDrag={onScrollEndDrag}
      onMomentumScrollBegin={onMomentumScrollBegin}
      onMomentumScrollEnd={onMomentumScrollEnd}
      contentOffset={initialContentOffset}
      contentContainerStyle={{ height: "100%" }}
      className="flex-1">
      {blocks.map((block, i) => (
        <View key={block.id} style={{ width: pageWidth, height: "100%" }}>
          {Math.abs(i - blockIdx) <= MOUNT_REACH[stage] ? (
            <BlockPage
              block={block}
              isActive={i === blockIdx}
              setsByBlockExercise={setsByBlockExercise}
              onValueChange={onValueChange}
              onApplyForward={onApplyForward}
              onSetDone={onSetDone}
              onSetManyDone={onSetManyDone}
            />
          ) : null}
        </View>
      ))}
    </Animated.ScrollView>
  );
}
