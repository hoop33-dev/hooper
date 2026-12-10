import { colors } from "@/src/constants/theme";
import { useReducedMotion } from "@/src/hooks/useReducedMotion";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { View, type DimensionValue, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { typeMetrics, type TypeVariant } from "./Typography";

const PULSE_MS = 900;
const DIM = 0.45;

/** One pulse clock for a whole screen's skeleton, so every block breathes in
 * step instead of drifting apart. */
const PulseContext = createContext<SharedValue<number> | null>(null);

function usePulseClock(): SharedValue<number> {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduced) {
      cancelAnimation(pulse);
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(DIM, {
        duration: PULSE_MS,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [reduced, pulse]);
  return pulse;
}

/** Wrap a screen's skeleton in this so its blocks pulse together. Takes the
 * place of the screen's content while it loads — lay it out with the same
 * padding and structure as the real content so nothing jumps on swap. */
export function SkeletonGroup({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: ViewStyle;
}) {
  // A group nested in another keeps the outer group's clock.
  const parent = useContext(PulseContext);
  const own = usePulseClock();
  return (
    <PulseContext.Provider value={parent ?? own}>
      <View
        className={className}
        style={style}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
        accessibilityState={{ busy: true }}>
        {children}
      </View>
    </PulseContext.Provider>
  );
}

type SkeletonProps = {
  width?: DimensionValue;
  /** Omit to size it with `className` instead (e.g. a component's own
   * NativeWind size classes, so the placeholder matches it exactly). */
  height?: number;
  /** Corner radius — defaults to a soft 6pt when `height` is given; pass
   * height/2 for a pill. Omit with a `rounded-*` className. */
  radius?: number;
  /** For blocks sitting on a surface-2 card, where the default tone would
   * vanish. */
  onCard?: boolean;
  className?: string;
  style?: ViewStyle;
};

/** A placeholder block. Inside a SkeletonGroup it shares the group's pulse;
 * on its own it runs its own. */
export function Skeleton(props: SkeletonProps) {
  const group = useContext(PulseContext);
  return group ? (
    <SkeletonBlock {...props} pulse={group} />
  ) : (
    <StandaloneSkeleton {...props} />
  );
}

function StandaloneSkeleton(props: SkeletonProps) {
  const pulse = usePulseClock();
  return <SkeletonBlock {...props} pulse={pulse} />;
}

function SkeletonBlock({
  width,
  height,
  radius = height === undefined ? undefined : 6,
  onCard = false,
  className,
  style,
  pulse,
}: SkeletonProps & { pulse: SharedValue<number> }) {
  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  // Full width by default; a className (e.g. flex-1, w-[3px]) sizes it
  // instead — a stretched child of a column still fills it.
  const resolvedWidth = width ?? (className ? undefined : "100%");
  return (
    <Animated.View
      className={className}
      style={[
        {
          width: resolvedWidth,
          height,
          borderRadius: radius,
          backgroundColor: onCard ? "rgba(255,255,255,0.09)" : colors.surface2,
        },
        style,
        animated,
      ]}
    />
  );
}

/** One line of text in `variant`, as a bar. Occupies the text's full line
 * height (the bar itself is about cap height, centred), so a skeleton laid
 * out like the real screen ends up the same height as it. */
export function SkeletonText({
  variant,
  width = "60%",
  onCard,
  className,
  style,
}: {
  variant: TypeVariant;
  width?: DimensionValue;
  onCard?: boolean;
  className?: string;
  style?: ViewStyle;
}) {
  const { fontSize, lineHeight } = typeMetrics(variant);
  const bar = Math.round(fontSize * 0.72);
  return (
    <View
      className={className}
      style={[{ height: lineHeight, justifyContent: "center" }, style]}>
      <Skeleton
        width={width}
        height={bar}
        radius={Math.min(6, bar / 2)}
        onCard={onCard}
      />
    </View>
  );
}

/** Button's shape (same size classes and rounding) — for a screen's CTA
 * while it loads. */
export function SkeletonButton({
  size = "lg",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass = { sm: "h-9", md: "h-12", lg: "h-14" }[size];
  return <Skeleton className={`rounded-2xl ${sizeClass} ${className}`} />;
}
