import { bodyFont, colors } from "@/src/constants/theme";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

type BackButtonProps = {
  label?: string;
  onPress: () => void;
  className?: string;
};

/**
 * The back link at the top-left of every pushed screen. The Pressable is 52px
 * tall for tapping; negative margins pull most of that back out of the layout.
 * The bottom pulls back 6px less than the top, which adds a little room below
 * the link on every screen, on top of the margin passed via `className`.
 */
export function BackButton({
  label = "Back",
  onPress,
  className = "mb-7",
}: BackButtonProps) {
  return (
    <View className={`self-start ${className}`}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        className="mt-[-18px] mb-[-12px] ml-[-6px] min-h-[52px] flex-row items-center gap-[4px] pr-[10px]"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <Svg width={22} height={22} viewBox="0 0 16 16" fill="none">
          <Path
            d="M10 3L5 8L10 13"
            stroke={colors.textSecondary}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text
          className="text-[16px]"
          style={{ fontFamily: bodyFont("500"), color: colors.textSecondary }}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}
