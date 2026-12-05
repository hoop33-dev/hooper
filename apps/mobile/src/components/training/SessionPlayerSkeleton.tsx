import {
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { View } from "react-native";

/** Same constants as the real player chrome (BlockTabs, ExerciseSetsCard). */
const TAB_BAR_HEIGHT = 44;
const DONE_SIZE = 38;
const TICK_ALL_SIZE = 34;
/** A FieldBox: unit label over a value, inside py-2 padding. */
const FIELD_HEIGHT = 54;

/** BlockProgressHeader: block pills on the left, Pause / Exit chips right. */
function HeaderSkeleton() {
  return (
    <View className="flex-row items-center justify-between px-5 pt-[54px] pb-2.5">
      <View className="flex-row items-center gap-1">
        <Skeleton width={22} height={3} radius={2} />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={8} height={3} radius={2} />
        ))}
      </View>
      <View className="flex-row items-center gap-2">
        <Skeleton width={78} height={30} radius={15} />
        <Skeleton width={52} height={30} radius={15} />
      </View>
    </View>
  );
}

/** SessionProgressBar: "x/y sets" and percentage over a thin bar. */
function ProgressSkeleton() {
  return (
    <View className="px-5 pb-3">
      <View className="mb-1.5 flex-row items-center justify-between">
        <SkeletonText variant="caption" width={70} />
        <SkeletonText variant="caption" width={28} />
      </View>
      <Skeleton height={4} radius={2} />
    </View>
  );
}

/** BlockTabs: a row of block names under a hairline. */
function TabsSkeleton() {
  return (
    <View
      className="border-border-subtle flex-row items-center gap-5 border-b px-5"
      style={{ height: TAB_BAR_HEIGHT }}>
      {[72, 64, 80].map((w, i) => (
        <SkeletonText key={i} variant="tab" width={w} />
      ))}
    </View>
  );
}

/** One placement card: exercise header (thumbnail, name, done count, tick
 * all) over its set rows (field boxes + done button). */
function ExerciseCardSkeleton({ sets }: { sets: number }) {
  return (
    <View className="mb-3 overflow-hidden rounded-2xl">
      <View className="bg-surface-2 border-border-subtle border px-4 py-3">
        <View className="flex-row items-start gap-3">
          <Skeleton width={56} height={56} radius={12} onCard />
          <View className="flex-1">
            <SkeletonText variant="title" width="65%" onCard />
            <SkeletonText
              variant="meta"
              width="35%"
              onCard
              className="mt-0.5"
            />
          </View>
          <View className="items-end gap-1.5">
            <SkeletonText variant="h4" width={30} onCard />
            <Skeleton
              width={TICK_ALL_SIZE}
              height={TICK_ALL_SIZE}
              radius={TICK_ALL_SIZE / 2}
              onCard
            />
          </View>
        </View>
      </View>
      <View className="bg-surface-2 border-border-subtle gap-2 border border-t-0 px-4 py-3">
        {Array.from({ length: sets }, (_, i) => (
          <View key={i} className="flex-row items-center gap-2">
            <Skeleton height={FIELD_HEIGHT} radius={8} onCard style={flex1} />
            <Skeleton height={FIELD_HEIGHT} radius={8} onCard style={flex1} />
            <Skeleton
              width={DONE_SIZE}
              height={DONE_SIZE}
              radius={DONE_SIZE / 2}
              onCard
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const flex1 = { flex: 1 } as const;

/** The session player while the session tree and the attempt load: its
 * chrome (header, progress, tabs, footer) and a block's first exercises,
 * laid out exactly like the real screen. */
export function SessionPlayerSkeleton() {
  return (
    <SkeletonGroup className="bg-surface flex-1">
      <HeaderSkeleton />
      <ProgressSkeleton />
      <TabsSkeleton />
      <View className="flex-1 overflow-hidden p-5">
        <View className="mb-4 flex-row items-center gap-2.5">
          <View
            className="h-5 w-1 rounded-full"
            style={{ backgroundColor: colors.surface2 }}
          />
          <View>
            <SkeletonText variant="h4" width={140} />
            <SkeletonText variant="meta" width={80} className="mt-0.5" />
          </View>
        </View>
        <ExerciseCardSkeleton sets={3} />
        <ExerciseCardSkeleton sets={2} />
      </View>
      <View className="border-border-subtle flex-row gap-2.5 border-t px-5 pt-2.5 pb-8">
        <SkeletonButton className="flex-1" />
        <SkeletonButton className="flex-[2]" />
      </View>
    </SkeletonGroup>
  );
}
