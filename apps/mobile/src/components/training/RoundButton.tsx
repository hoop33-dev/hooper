import { colors } from "@/src/constants/theme";
import type { ReactNode } from "react";
import { Pressable } from "react-native";

/** A round control under a big ring — the session timer's Reset / Start /
 * Lap and the pause screen's End / Resume. `primary` is the orange one. */
export function RoundButton({
  size,
  label,
  primary,
  disabled,
  onPress,
  children,
}: {
  size: number;
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: primary ? colors.brandOrange : colors.surface3,
        opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        transform: [{ scale: pressed && !disabled ? 0.96 : 1 }],
      })}>
      {children}
    </Pressable>
  );
}
