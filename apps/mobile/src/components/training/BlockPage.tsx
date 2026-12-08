import { H4, Meta } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import {
  useBlockAutoScroll,
  type AutoScrollItem,
} from "@/src/hooks/useBlockAutoScroll";
import { isSequenceBlockExercise } from "@/src/lib/sequenceDisplay";
import type { AthleteBlock } from "@hooper/api";
import { memo, useMemo } from "react";
import { ScrollView, View, type LayoutRectangle } from "react-native";

import {
  ExerciseSetsCard,
  type GroupSetTarget,
  type SetRowState,
} from "./ExerciseSetsCard";
import { SequenceSetsCard } from "./sequence/SequenceSetsCard";
import { SupersetBlock } from "./SupersetBlock";

type BlockPageProps = {
  block: AthleteBlock;
  /** True when this is the block currently on screen in the pager — drives
   * the "jump to first incomplete card" auto-scroll on block switch. */
  isActive: boolean;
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
};

function isExerciseFullyDone(sets: SetRowState[] | undefined): boolean {
  return !!sets && sets.length > 0 && sets.every((s) => s.done);
}

/** One auto-scroll item per exercise for a plain block, or one per round for
 * a superset block (since the athlete completes a whole round at a time). */
function useBlockPageAutoScroll(
  block: AthleteBlock,
  isActive: boolean,
  setsByBlockExercise: Record<string, SetRowState[]>,
  rounds: number,
) {
  const items = useMemo<AutoScrollItem[]>(() => {
    if (!block.is_superset) {
      return block.exercises.map((be) => ({
        id: be.id,
        done: isExerciseFullyDone(setsByBlockExercise[be.id]),
      }));
    }
    return Array.from({ length: rounds }, (_, roundIndex) => ({
      id: `round-${roundIndex}`,
      done: block.exercises.every(
        (be) => setsByBlockExercise[be.id]?.[roundIndex]?.done ?? false,
      ),
    }));
  }, [block, setsByBlockExercise, rounds]);

  return useBlockAutoScroll(isActive, items);
}

/** A plain block's card for one placement: the set-by-set sequence card,
 * or the regular exercise card. */
function PlacementCard(props: React.ComponentProps<typeof ExerciseSetsCard>) {
  const { blockExercise } = props;
  return isSequenceBlockExercise(blockExercise) ? (
    <SequenceSetsCard {...props} blockExercise={blockExercise} />
  ) : (
    <ExerciseSetsCard {...props} />
  );
}

/** "2 exercises · 1 sequence" — sequences counted on their own. */
function placementCountLabel(block: AthleteBlock): string {
  const sequences = block.exercises.filter(isSequenceBlockExercise).length;
  const exercises = block.exercises.length - sequences;
  const plural = (n: number, word: string) =>
    `${n} ${word}${n === 1 ? "" : "s"}`;
  return [
    exercises || !sequences ? plural(exercises, "exercise") : null,
    sequences ? plural(sequences, "sequence") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function BlockHeader({
  block,
  rounds,
}: {
  block: AthleteBlock;
  rounds: number;
}) {
  return (
    <View className="mb-4 flex-row items-center gap-2.5">
      <View
        className="h-5 w-1 rounded-full"
        style={{ backgroundColor: colors.brandOrange }}
      />
      <View>
        <H4 style={{ color: colors.brandOrange }}>{block.name}</H4>
        <Meta className="mt-0.5">
          {placementCountLabel(block)}
          {block.is_superset
            ? ` · ${rounds} round${rounds === 1 ? "" : "s"}`
            : ""}
        </Meta>
      </View>
    </View>
  );
}

type BlockCardsProps = Omit<BlockPageProps, "isActive"> & {
  rounds: number;
  onCardLayout: (id: string, layout: LayoutRectangle) => void;
};

/** The block's header and cards. Memoised apart from the page so a page
 * becoming (or ceasing to be) the active one — which only matters to its
 * auto-scroll — doesn't re-render every card in it: that was most of the
 * ~200ms a block switch spent rendering. */
const BlockCards = memo(function BlockCards({
  block,
  rounds,
  setsByBlockExercise,
  onValueChange,
  onApplyForward,
  onSetDone,
  onSetManyDone,
  onCardLayout,
}: BlockCardsProps) {
  return (
    <>
      <BlockHeader block={block} rounds={rounds} />

      {block.is_superset ? (
        <SupersetBlock
          block={block}
          setsByBlockExercise={setsByBlockExercise}
          onValueChange={onValueChange}
          onApplyForward={onApplyForward}
          onSetDone={onSetDone}
          onSetManyDone={onSetManyDone}
          onCardLayout={onCardLayout}
        />
      ) : (
        block.exercises.map((be) => (
          <View
            key={be.id}
            onLayout={(e) => onCardLayout(be.id, e.nativeEvent.layout)}>
            <PlacementCard
              blockExercise={be}
              sets={setsByBlockExercise[be.id] ?? []}
              onValueChange={(setIndex, position, value) =>
                onValueChange(be.id, setIndex, position, value)
              }
              onApplyForward={(position, value, targets) =>
                onApplyForward(be.id, position, value, targets)
              }
              onSetDone={(setIndex) => onSetDone(be.id, setIndex)}
              onSetManyDone={onSetManyDone}
            />
          </View>
        ))
      )}
    </>
  );
});

/** A single block's vertically-scrolling exercise list — one page inside the
 * horizontal block pager in BlockContent. */
export const BlockPage = memo(function BlockPage({
  isActive,
  ...cards
}: BlockPageProps) {
  const { block, setsByBlockExercise } = cards;
  const rounds = block.sets ?? block.exercises[0]?.sets ?? 0;
  const {
    scrollRef,
    onViewportLayout,
    onScroll,
    onScrollBeginDrag,
    onContentSizeChange,
    registerCardLayout,
  } = useBlockPageAutoScroll(block, isActive, setsByBlockExercise, rounds);

  return (
    <ScrollView
      ref={scrollRef}
      onLayout={onViewportLayout}
      onScroll={onScroll}
      onScrollBeginDrag={onScrollBeginDrag}
      onContentSizeChange={onContentSizeChange}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
      className="flex-1">
      <BlockCards
        {...cards}
        rounds={rounds}
        onCardLayout={registerCardLayout}
      />
    </ScrollView>
  );
});
