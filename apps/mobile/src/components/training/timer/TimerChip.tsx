import { CheckIcon } from "@/src/components/dashboard/icons";
import { Caption } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { useNow, useSessionTimersState } from "@/src/hooks/useSessionTimers";
import {
  chipDisplay,
  type ChipDisplay,
  type SessionTimers,
} from "@/src/lib/sessionTimers";
import { Pressable } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { StopwatchIcon } from "../icons";

const POP = {
  "0%": { opacity: 0, transform: [{ scale: 0.4 }] },
  "60%": { opacity: 1, transform: [{ scale: 1.15 }] },
  "100%": { opacity: 1, transform: [{ scale: 1 }] },
};
/** A paused timer's digits breathe so it doesn't read as running. */
const BLINK = {
  "0%": { opacity: 1 },
  "50%": { opacity: 0.35 },
  "100%": { opacity: 1 },
};

const ACTIVE_BG = "rgba(241,88,37,0.16)";
const ACTIVE_BORDER = "rgba(241,88,37,0.55)";
const MINI_R = 4.5;
const MINI_C = 2 * Math.PI * MINI_R;

const CHIP = "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5";

/** The Timer button beside Pause / Exit. Idle it reads "Timer"; with a timer
 * going it turns orange and shows the live time — the countdown when both
 * are running — and goes green with "Time!" when a countdown finishes. */
export function TimerChip({
  timers,
  onPress,
}: {
  timers: SessionTimers;
  onPress: () => void;
}) {
  const state = useSessionTimersState(timers);
  const running = state.countdown.running || state.stopwatch.running;
  const now = useNow(running, 250);
  const display = chipDisplay(state, now);

  if (display.kind === "done") return <DoneChip onPress={onPress} />;
  if (display.kind === "idle") {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Open timer"
        className={CHIP}
        style={{
          backgroundColor: colors.surface2,
          borderColor: colors.borderSubtle,
        }}>
        <StopwatchIcon size={11} color={colors.textSecondary} />
        <Caption>Timer</Caption>
      </Pressable>
    );
  }
  return <ActiveChip display={display} onPress={onPress} />;
}

function DoneChip({ onPress }: { onPress: () => void }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={
        reduced
          ? undefined
          : {
              animationName: POP,
              animationDuration: 500,
              animationTimingFunction: "ease-out",
              animationFillMode: "both",
            }
      }>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Timer finished. Open timer"
        className={CHIP}
        style={{
          backgroundColor: colors.success,
          borderColor: colors.success,
        }}>
        <CheckIcon size={11} color="#fff" />
        <Caption className="text-white">Time!</Caption>
      </Pressable>
    </Animated.View>
  );
}

function ActiveChip({
  display,
  onPress,
}: {
  display: Extract<ChipDisplay, { kind: "countdown" | "stopwatch" }>;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const what = display.kind === "countdown" ? "Countdown" : "Stopwatch";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${what} ${display.label}${display.running ? "" : ", paused"}. Open timer`}
      className={CHIP}
      style={{ backgroundColor: ACTIVE_BG, borderColor: ACTIVE_BORDER }}>
      {display.kind === "countdown" ? (
        <MiniRing fraction={display.fraction} />
      ) : (
        <StopwatchIcon size={11} color={colors.brandLightOrange} />
      )}
      <Animated.View
        style={
          display.running || reduced
            ? undefined
            : {
                animationName: BLINK,
                animationDuration: 1200,
                animationIterationCount: "infinite",
                animationTimingFunction: "ease-in-out",
              }
        }>
        <Caption
          style={{
            color: colors.brandLightOrange,
            fontVariant: ["tabular-nums"],
          }}>
          {display.label}
        </Caption>
      </Animated.View>
    </Pressable>
  );
}

/** A countdown's time left, as a ring draining in the button. */
function MiniRing({ fraction }: { fraction: number }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 12 12">
      <Circle
        cx={6}
        cy={6}
        r={MINI_R}
        fill="none"
        stroke="rgba(246,141,104,0.3)"
        strokeWidth={2}
      />
      <Circle
        cx={6}
        cy={6}
        r={MINI_R}
        fill="none"
        stroke={colors.brandLightOrange}
        strokeWidth={2}
        strokeDasharray={`${MINI_C * fraction} ${MINI_C}`}
        transform="rotate(-90 6 6)"
      />
    </Svg>
  );
}
