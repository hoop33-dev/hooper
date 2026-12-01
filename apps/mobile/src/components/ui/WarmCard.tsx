import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

// Light brand orange (colors.brandLightOrange) fading out across the card —
// a subtle warm glow from the top-left over the standard surface-2 card.
const GLOW = ["rgba(246,141,104,0.13)", "rgba(246,141,104,0)"] as const;

type WarmCardProps = {
  children: ReactNode;
  /** Outer card — margin, padding, rounding. Must include `rounded-*`. */
  className: string;
  onPress?: () => void;
};

/** Surface-2 card with a faint light-orange diagonal gradient — the active
 * program card on the home screen and the program detail header. */
export function WarmCard({ children, className, onPress }: WarmCardProps) {
  const Container = onPress ? Pressable : View;
  return (
    <Container
      onPress={onPress}
      className={`bg-surface-2 overflow-hidden ${className}`}>
      <LinearGradient
        colors={GLOW}
        locations={[0, 0.75]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </Container>
  );
}
