import { colors } from "@/src/constants/theme";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { Caption } from "@/src/components/ui";
import { PauseIcon, PlayIcon } from "./icons";

type BlockProgressHeaderProps = {
  blockCount: number;
  /** Live pixel scroll offset of the block pager — the pills follow it on
   * the UI thread, so they move with the swipe rather than after it. */
  scrollX: SharedValue<number>;
  doneFlags: boolean[];
  paused: boolean;
  pausing: boolean;
  onTogglePause: () => void;
  onExit: () => void;
};

export function BlockProgressHeader({
  blockCount,
  scrollX,
  doneFlags,
  paused,
  pausing,
  onTogglePause,
  onExit,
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
        <Pressable
          onPress={onTogglePause}
          disabled={pausing}
          className="flex-row items-center gap-1.5 rounded-full border px-3 py-1.5"
          style={{
            backgroundColor: paused ? colors.brandOrange : colors.surface2,
            borderColor: paused ? colors.brandOrange : colors.borderSubtle,
          }}>
          {paused ? (
            <PlayIcon size={10} color="#fff" />
          ) : (
            <PauseIcon size={10} color={colors.textSecondary} />
          )}
          <Caption className={paused ? "text-white" : ""}>
            {paused ? "Resume" : "Pause"}
          </Caption>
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
