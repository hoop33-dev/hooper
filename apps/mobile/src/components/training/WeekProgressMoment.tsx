import { CheckIcon } from "@/src/components/dashboard/icons";
import { BodySm, Hero, Overline, Title } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import type { WeekMomentData } from "@/src/queries/training";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  useWindowDimensions,
  View,
  type LayoutRectangle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Confetti } from "./Confetti";

/** When the session's circle fills, from the screen appearing. */
const FILL_AT_MS = 650;
/** When the moment hands back, from the screen appearing. */
const FINISH_AT_MS = 2900;
const REDUCED_FINISH_AT_MS = 1500;

const MAX_DOT = 58;
const MIN_DOT = 34;
const DOT_GAP = 14;
const SIDE_PADDING = 30;

const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
/** A number rolling in from below as it replaces the old one. */
const ROLL_IN = {
  from: { opacity: 0, transform: [{ translateY: 14 }] },
  to: { opacity: 1, transform: [{ translateY: 0 }] },
};

const FADE_IN = {
  from: { opacity: 0 },
  to: { opacity: 1 },
};

const POP = {
  "0%": { opacity: 0, transform: [{ scale: 0.4 }] },
  "60%": { opacity: 1, transform: [{ scale: 1.15 }] },
  "100%": { opacity: 1, transform: [{ scale: 1 }] },
};

/** Circles shrink to fit a long week on one line; past that they wrap. */
function dotSize(count: number, screenWidth: number): number {
  const available = screenWidth - SIDE_PADDING * 2;
  const fit = (available - DOT_GAP * (count - 1)) / Math.max(1, count);
  return Math.max(MIN_DOT, Math.min(MAX_DOT, Math.floor(fit)));
}

function WeekDot({
  size,
  label,
  state,
  pop,
}: {
  size: number;
  label: number;
  state: "done" | "fresh" | "upcoming";
  pop: boolean;
}) {
  const shared = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  if (state === "upcoming") {
    return (
      <View
        style={{
          ...shared,
          borderWidth: 2,
          borderStyle: "dashed",
          borderColor: "rgba(255,255,255,0.25)",
        }}>
        <Title style={{ fontSize: size * 0.35, color: colors.textSecondary }}>
          {label}
        </Title>
      </View>
    );
  }
  return (
    <Animated.View
      style={{
        ...shared,
        backgroundColor: state === "fresh" ? colors.success : colors.surface3,
        ...(pop
          ? {
              animationName: POP,
              animationDuration: 500,
              animationTimingFunction: "ease-out",
              animationFillMode: "both",
            }
          : null),
      }}>
      <CheckIcon size={Math.round(size * 0.42)} color="#fff" />
    </Animated.View>
  );
}

const HERO_TEXT = { fontSize: 40, lineHeight: 42 };

type Origin = { x: number; y: number };

/** Where the fresh circle's centre is within the moment's root, from the
 * layouts of the column, the row of circles and the circle itself. */
function useBurstOrigin() {
  const layouts = useRef<{
    column?: LayoutRectangle;
    row?: LayoutRectangle;
    dot?: LayoutRectangle;
  }>({});
  const [origin, setOrigin] = useState<Origin | null>(null);
  const record = (key: "column" | "row" | "dot", layout: LayoutRectangle) => {
    layouts.current[key] = layout;
    const { column, row, dot } = layouts.current;
    if (column && row && dot)
      setOrigin({
        x: column.x + row.x + dot.x + dot.width / 2,
        y: column.y + row.y + dot.y + dot.height / 2,
      });
  };
  return { origin, record };
}

/** The moment's timeline: the circle fills at FILL_AT_MS, then `onFinish`
 * runs once — on its own, or early via the returned `finish` (a tap). */
function useMomentTimeline(reducedMotion: boolean, onFinish: () => void) {
  const [filled, setFilled] = useState(reducedMotion);
  const finished = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onFinishRef.current();
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    const fill = reducedMotion
      ? null
      : setTimeout(() => setFilled(true), FILL_AT_MS);
    const end = setTimeout(
      () => finishRef.current(),
      reducedMotion ? REDUCED_FINISH_AT_MS : FINISH_AT_MS,
    );
    return () => {
      if (fill) clearTimeout(fill);
      clearTimeout(end);
    };
  }, [reducedMotion]);

  return { filled, finish };
}

function dotState(
  session: WeekMomentData["weekSessions"][number],
  isThis: boolean,
  filled: boolean,
): "done" | "fresh" | "upcoming" {
  if (isThis && filled) return "fresh";
  return session.done ? "done" : "upcoming";
}

/** The week's sessions as circles; reports where this session's sits. */
function WeekDots({
  data,
  filled,
  pop,
  onRowLayout,
  onDotLayout,
}: {
  data: WeekMomentData;
  filled: boolean;
  pop: boolean;
  onRowLayout: (layout: LayoutRectangle) => void;
  onDotLayout: (layout: LayoutRectangle) => void;
}) {
  const { width } = useWindowDimensions();
  const size = dotSize(data.weekSessions.length, width);
  return (
    <View
      className="mb-9 flex-row flex-wrap justify-center"
      style={{ gap: DOT_GAP }}
      onLayout={(e) => onRowLayout(e.nativeEvent.layout)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {data.weekSessions.map((s) => {
        const isThis = s.id === data.sessionId;
        return (
          <View
            key={s.id}
            onLayout={
              isThis ? (e) => onDotLayout(e.nativeEvent.layout) : undefined
            }>
            <WeekDot
              // Remount on fill so the pop plays from the start.
              key={isThis && filled ? "filled" : "before"}
              size={size}
              label={s.position + 1}
              state={dotState(s, isThis, filled)}
              pop={isThis && pop}
            />
          </View>
        );
      })}
    </View>
  );
}

/** A count that rolls up into place when it changes (not on first show). */
function RollingNumber({
  value,
  render,
}: {
  value: number;
  render: (value: number) => React.ReactNode;
}) {
  const first = useRef(value);
  const rolls = value !== first.current;
  return (
    <Animated.View
      key={value}
      style={
        rolls
          ? {
              animationName: ROLL_IN,
              animationDuration: 380,
              animationTimingFunction: "ease-out",
              animationFillMode: "both",
            }
          : undefined
      }>
      {render(value)}
    </Animated.View>
  );
}

/** "Program name … 12 of 24" over a bar that grows to the new count. */
function ProgramBar({
  name,
  done,
  total,
}: {
  name: string;
  done: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  const width = useSharedValue(pct);
  useEffect(() => {
    width.value = withTiming(pct, { duration: 700, easing: EASE_OUT_EXPO });
  }, [pct, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return (
    <View className="w-full">
      <View className="mb-2 flex-row justify-between gap-3">
        <BodySm className="flex-1" numberOfLines={1}>
          {name}
        </BodySm>
        <View className="flex-row">
          <RollingNumber
            value={done}
            render={(v) => <BodySm className="text-text-primary">{v}</BodySm>}
          />
          <BodySm className="text-text-primary"> of {total}</BodySm>
        </View>
      </View>
      <View
        className="bg-surface-2 overflow-hidden rounded-full"
        style={{ height: 6 }}>
        <Animated.View
          className="bg-brand-light-orange h-full rounded-full"
          style={fill}
        />
      </View>
    </View>
  );
}

/** "Week fills up": shown after the athlete saves a finished session. This
 * week's sessions as circles — this session's fills green with a confetti
 * burst, the week's count ticks up and the program bar grows — then
 * `onFinish` (also on tap, to skip). Under reduced motion it shows the
 * finished state, still, for a moment instead. */
export function WeekProgressMoment({
  data,
  onFinish,
}: {
  data: WeekMomentData;
  onFinish: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const { filled, finish } = useMomentTimeline(reducedMotion, onFinish);
  const { origin, record } = useBurstOrigin();

  const weekDone = data.weekSessions.filter((s) =>
    s.id === data.sessionId ? filled || s.done : s.done,
  ).length;

  return (
    <Pressable
      onPress={finish}
      accessibilityRole="button"
      accessibilityHint="Continues to your sessions"
      className="bg-surface flex-1">
      <Animated.View
        className="flex-1"
        style={{
          animationName: FADE_IN,
          animationDuration: 250,
          animationTimingFunction: "ease-out",
        }}>
        <View
          className="flex-1 items-center justify-center"
          style={{ paddingHorizontal: SIDE_PADDING, paddingBottom: 60 }}
          onLayout={(e) => record("column", e.nativeEvent.layout)}
          accessibilityLiveRegion="polite">
          <Overline
            className="mb-2.5"
            style={{ color: colors.brandLightOrange }}>
            {data.totalWeeks
              ? `Week ${data.weekNumber} of ${data.totalWeeks}`
              : `Week ${data.weekNumber}`}
          </Overline>
          <View
            className="mb-7 flex-row justify-center"
            accessible
            accessibilityLabel={`${weekDone} of ${data.weekSessions.length} this week`}>
            <RollingNumber
              value={weekDone}
              render={(v) => <Hero style={HERO_TEXT}>{v}</Hero>}
            />
            <Hero style={HERO_TEXT}>
              {" "}
              of {data.weekSessions.length} this week
            </Hero>
          </View>
          <WeekDots
            data={data}
            filled={filled}
            pop={filled && !reducedMotion}
            onRowLayout={(l) => record("row", l)}
            onDotLayout={(l) => record("dot", l)}
          />
          <ProgramBar
            name={data.programName}
            done={filled ? data.programDoneAfter : data.programDoneBefore}
            total={data.programTotal}
          />
        </View>
        {!reducedMotion && origin ? (
          // Mounted early, paused, so the burst starts with the fill.
          <Confetti origin={origin} running={filled} />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}
