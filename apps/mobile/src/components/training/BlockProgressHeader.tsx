import { colors } from "@/src/constants/theme";
import type { ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { Caption } from "@/src/components/ui";
import { PauseIcon } from "./icons";

type BlockProgressHeaderProps = {
  blockCount: number;
  /** Live pixel scroll offset of the block pager — the pills follow it on
   * the UI thread, so they move with the swipe rather than after it. */
  scrollX: SharedValue<number>;
  doneFlags: boolean[];
  pausing: boolean;
  onTogglePause: () => void;
  onExit: () => void;
  /** The session timer's button, shown before Pause. */
  timer?: ReactNode;
};

export function BlockProgressHeader({
  blockCount,
  scrollX,
  doneFlags,
  pausing,
  onTogglePause,
  onExit,
  timer,
}: BlockProgressHeaderProps) {
  const { width: pageWidth } = useWindowDimensions();
  return (
    <View className="flex-row items-center justify-between px-5 pt-[54px] pb-2.5">
      <View className="flex-row items-center gap-1">
        {Array.from({ length: blockCount }, (_, i) => (
          <ProgressPill
            key={i}
            index={i}
            done={doneFlags[i]}
            scrollX={scrollX}
            pageWidth={pageWidth}
          />
        ))}
      </View>
      <View className="flex-row items-center gap-2">
        {timer}
        {/* Stays "Pause" while paused: the pause screen covers it, and
         * flipping it to an orange Resume just flashes as the screen opens. */}
        <Pressable
          onPress={onTogglePause}
          disabled={pausing}
          accessibilityRole="button"
          accessibilityLabel="Pause workout"
          className="flex-row items-center gap-1.5 rounded-full border px-3 py-1.5"
          style={{
            backgroundColor: colors.surface2,
            borderColor: colors.borderSubtle,
          }}>
          <PauseIcon size={10} color={colors.textSecondary} />
          <Caption>Pause</Caption>
        </Pressable>
        <Pressable
          onPress={onExit}
          className="rounded-full border px-3 py-1.5"
          style={{
            backgroundColor: colors.surface2,
            borderColor: colors.borderSubtle,
          }}>
          <Caption>Exit</Caption>
        </Pressable>
      </View>
    </View>
  );
}

/** Widens as its block's page comes into view, tracking the pager. */
function ProgressPill({
  index,
  done,
  scrollX,
  pageWidth,
}: {
  index: number;
  done: boolean;
  scrollX: SharedValue<number>;
  pageWidth: number;
}) {
  const style = useAnimatedStyle(() => {
    const distance =
      pageWidth > 0 ? Math.abs(scrollX.value / pageWidth - index) : index;
    const active = distance < 0.5;
    return {
      width: 8 + 14 * Math.max(0, 1 - distance),
      backgroundColor: done
        ? colors.success
        : active
          ? colors.brandOrange
          : "rgba(255,255,255,0.1)",
    };
  });

  return <Animated.View className="h-[3px] rounded-full" style={style} />;
}
