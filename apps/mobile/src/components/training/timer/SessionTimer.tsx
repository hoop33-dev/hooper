import { CheckIcon, XIcon } from "@/src/components/dashboard/icons";
import { BodySm, H1, H2, ScreenTitle, TabLabel } from "@/src/components/ui";
import { BlurBackdrop } from "@/src/components/ui/BlurBackdrop";
import { colors } from "@/src/constants/theme";
import { useCelebration } from "@/src/hooks/useCelebration";
import { useNow, useSessionTimersState } from "@/src/hooks/useSessionTimers";
import {
  COUNTDOWN_PRESETS_S,
  elapsedMs,
  formatCountdown,
  formatStopwatch,
  isCountdownActive,
  isStopwatchActive,
  remainingMs,
  type CountdownState,
  type Lap,
  type SessionTimers,
  type SessionTimersState,
  type TimerTab,
} from "@/src/lib/sessionTimers";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { Confetti } from "../Confetti";
import { PauseIcon, PencilIcon, PlayIcon } from "../icons";
import { RoundButton } from "../RoundButton";
import { TimerKeypad } from "./TimerKeypad";

const RING = 240;
const R = 104;
const CIRC = 2 * Math.PI * R;
const MINUTE = 60_000;
/** Lighter than `success` so a best lap's time stays readable on the dark
 * surface. */
const BEST_LAP_GREEN = "#5FC48D";

const POP = {
  "0%": { opacity: 0, transform: [{ scale: 0.4 }] },
  "60%": { opacity: 1, transform: [{ scale: 1.15 }] },
  "100%": { opacity: 1, transform: [{ scale: 1 }] },
};
const PULSE = {
  "0%": { transform: [{ scale: 1 }] },
  "40%": { transform: [{ scale: 1.12 }] },
  "100%": { transform: [{ scale: 1 }] },
};
const RISE = {
  from: { opacity: 0, transform: [{ translateY: 16 }] },
  to: { opacity: 1, transform: [{ translateY: 0 }] },
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The full-screen session timer: Stopwatch and Countdown tabs over one big
 * ring. In Stopwatch the ring sweeps once a minute like a second hand; in
 * Countdown it drains, and finishes with a green ring, a tick and confetti.
 * The two timers are independent — switching tabs never stops either — and
 * closing leaves both running in the header's Timer button.
 */
export function SessionTimer({
  timers,
  onClose,
  blurTarget,
}: {
  timers: SessionTimers;
  onClose: () => void;
  /** The player content behind, which the backdrop blurs. */
  blurTarget: RefObject<View | null>;
}) {
  const state = useSessionTimersState(timers);
  const insets = useSafeAreaInsets();
  const [keypad, setKeypad] = useState(false);
  const { tab, countdown: cd } = state;

  // Closing while looking at a finished countdown counts as seeing it: it
  // goes back to its full time, so the header button falls back to a
  // running stopwatch instead of sitting on "Time!".
  const close = () => {
    const now = timers.getState();
    if (now.tab === "countdown" && now.countdown.done) timers.resetCountdown();
    onClose();
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (keypad) setKeypad(false);
      else close();
      return true;
    });
    return () => sub.remove();
  });

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <BlurBackdrop blurTarget={blurTarget} />
      <Animated.View
        entering={FadeIn.duration(220)}
        style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 8 }]}>
        <View className="mb-3.5 flex-row items-center justify-between px-5">
          <ScreenTitle>Timer</ScreenTitle>
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close timer"
            className="bg-surface-2 h-10 w-10 items-center justify-center rounded-full">
            <XIcon size={16} color="#fff" />
          </Pressable>
        </View>
        <TabSwitch state={state} onSelect={timers.setTab} />
        <View className="min-h-0 flex-1 items-center pt-6">
          {tab === "countdown" ? (
            <CountdownBody
              state={state}
              timers={timers}
              onEdit={() => setKeypad(true)}
            />
          ) : (
            <StopwatchBody state={state} />
          )}
        </View>
        <Controls
          tab={tab}
          state={state}
          timers={timers}
          bottomInset={insets.bottom}
        />
        {keypad ? (
          <TimerKeypad
            initialMs={cd.durationMs}
            onClose={() => setKeypad(false)}
            onConfirm={(ms) => {
              timers.setCountdownDuration(ms);
              setKeypad(false);
            }}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

function TabSwitch({
  state,
  onSelect,
}: {
  state: SessionTimersState;
  onSelect: (tab: TimerTab) => void;
}) {
  const tabs: { key: TimerTab; label: string; active: boolean }[] = [
    {
      key: "stopwatch",
      label: "Stopwatch",
      active: isStopwatchActive(state.stopwatch),
    },
    {
      key: "countdown",
      label: "Countdown",
      active: isCountdownActive(state.countdown),
    },
  ];
  return (
    <View
      accessibilityRole="tablist"
      className="bg-surface-2 mx-5 flex-row rounded-xl p-1">
      {tabs.map(({ key, label, active }) => {
        const selected = state.tab === key;
        // A dot on the other tab says that timer is still going.
        const dot =
          !selected && active
            ? key === "countdown" && state.countdown.done
              ? colors.success
              : colors.brandOrange
            : null;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={dot ? `${label}, running` : label}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-[10px] py-2.5"
            style={{
              backgroundColor: selected ? colors.surface3 : "transparent",
            }}>
            <TabLabel
              style={{
                color: selected ? colors.textPrimary : colors.textSecondary,
              }}>
              {label}
            </TabLabel>
            {dot ? (
              <View
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: dot }}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Drives the ring on the UI thread: one linear animation per run, rather
 * than a re-render per tick, so it moves smoothly even on a 5s countdown. */
function useRingProgress(state: SessionTimersState): SharedValue<number> {
  const progress = useSharedValue(0);
  const { tab, countdown, stopwatch } = state;

  useEffect(() => {
    // Read through the latest state; the deps below list exactly the fields
    // that change the ring's motion (not every tick of the store).
    const cd = countdown;
    const sw = stopwatch;
    cancelAnimation(progress);
    const now = Date.now();
    if (tab === "countdown") {
      if (cd.done) {
        progress.value = withTiming(1, {
          duration: 450,
          easing: Easing.bezier(0.16, 1, 0.3, 1),
        });
        return;
      }
      const rem = remainingMs(cd, now);
      const fraction = cd.durationMs > 0 ? rem / cd.durationMs : 0;
      if (!cd.running) {
        progress.value = withTiming(fraction, { duration: 200 });
        return;
      }
      progress.value = fraction;
      progress.value = withTiming(0, {
        duration: rem,
        easing: Easing.linear,
      });
      return;
    }
    const e = elapsedMs(sw, now);
    const phase = (e % MINUTE) / MINUTE;
    progress.value = phase;
    if (!sw.running) return;
    // Sweep to the top of the minute, then jump back and sweep each minute.
    progress.value = withSequence(
      withTiming(1, { duration: MINUTE - (e % MINUTE), easing: Easing.linear }),
      withRepeat(
        withSequence(
          withTiming(0, { duration: 0 }),
          withTiming(1, { duration: MINUTE, easing: Easing.linear }),
        ),
        -1,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    progress,
    tab,
    countdown.running,
    countdown.startedAt,
    countdown.base,
    countdown.durationMs,
    countdown.done,
    stopwatch.running,
    stopwatch.startedAt,
    stopwatch.base,
  ]);

  return progress;
}

function Ring({
  state,
  visible,
  children,
}: {
  state: SessionTimersState;
  visible: boolean;
  children: ReactNode;
}) {
  const progress = useRingProgress(state);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRC * (1 - progress.value),
  }));
  const done = state.tab === "countdown" && state.countdown.done;
  return (
    <View style={{ width: RING, height: RING, marginBottom: 24 }}>
      <Svg
        width={RING}
        height={RING}
        viewBox={`0 0 ${RING} ${RING}`}
        style={StyleSheet.absoluteFill}>
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={10}
        />
        {visible ? (
          <AnimatedCircle
            cx={RING / 2}
            cy={RING / 2}
            r={R}
            fill="none"
            stroke={done ? colors.success : colors.brandOrange}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            animatedProps={animatedProps}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        ) : null}
      </Svg>
      <View
        style={StyleSheet.absoluteFill}
        className="items-center justify-center">
        {children}
      </View>
    </View>
  );
}

/** The big digits — shrunk to fit inside the ring if a long stopwatch
 * time would overflow it. */
function BigTime({ children, color }: { children: string; color?: string }) {
  return (
    <H1
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{
        maxWidth: 190,
        color: color ?? colors.textPrimary,
        fontVariant: ["tabular-nums"],
      }}>
      {children}
    </H1>
  );
}

function CountdownBody({
  state,
  timers,
  onEdit,
}: {
  state: SessionTimersState;
  timers: SessionTimers;
  onEdit: () => void;
}) {
  const cd = state.countdown;
  const reduced = useReducedMotion();
  const now = useNow(cd.running, 100);
  const rem = remainingMs(cd, now);
  const celebrating = useCelebration(cd.done, !reduced, 2400);

  return (
    <>
      <View>
        <Ring state={state} visible>
          <CountdownCenter cd={cd} rem={rem} onEdit={onEdit} />
        </Ring>
        {/* Mounted (paused) for the whole run so the burst starts on the
         * zero, not a few frames after while 70 animations set up. */}
        {!reduced && (cd.running || celebrating !== null) ? (
          <Confetti
            origin={{ x: RING / 2, y: RING / 2 }}
            running={celebrating !== null}
          />
        ) : null}
      </View>
      <View className="min-h-24 w-full flex-1 items-center pb-3">
        {cd.done ? (
          <TimeUp durationMs={cd.durationMs} />
        ) : isCountdownActive(cd) ? (
          <BodySm>of {formatCountdown(cd.durationMs)}</BodySm>
        ) : (
          <Presets
            durationMs={cd.durationMs}
            onPick={timers.setCountdownDuration}
            onCustom={onEdit}
          />
        )}
      </View>
    </>
  );
}

/** Inside the ring: the tick when done, the editable time when idle, else
 * the live time — pulsing orange on the last three seconds. */
function CountdownCenter({
  cd,
  rem,
  onEdit,
}: {
  cd: CountdownState;
  rem: number;
  onEdit: () => void;
}) {
  const reduced = useReducedMotion();
  if (cd.done) {
    return (
      <Animated.View
        className="h-24 w-24 items-center justify-center rounded-full"
        style={{
          backgroundColor: colors.success,
          ...(reduced
            ? null
            : {
                animationName: POP,
                animationDuration: 500,
                animationTimingFunction: "ease-out",
                animationFillMode: "both",
              }),
        }}>
        <CheckIcon size={40} color="#fff" />
      </Animated.View>
    );
  }
  if (!isCountdownActive(cd)) {
    return (
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`Countdown ${formatCountdown(cd.durationMs)}. Set your own time`}
        className="items-center">
        <BigTime>{formatCountdown(rem)}</BigTime>
        <View className="mt-1 flex-row items-center gap-1">
          <PencilIcon size={11} color={colors.brandLightOrange} />
          <TabLabel style={{ color: colors.brandLightOrange }}>Edit</TabLabel>
        </View>
      </Pressable>
    );
  }
  const secs = Math.ceil(rem / 1000);
  const last3 = cd.running && secs <= 3 && secs > 0;
  return (
    <Animated.View
      key={last3 ? secs : "steady"}
      accessibilityLabel={`${formatCountdown(rem)} left`}
      style={
        last3 && !reduced
          ? {
              animationName: PULSE,
              animationDuration: 400,
              animationTimingFunction: "ease-out",
            }
          : undefined
      }>
      <BigTime color={last3 ? colors.brandLightOrange : undefined}>
        {formatCountdown(rem)}
      </BigTime>
    </Animated.View>
  );
}

function TimeUp({ durationMs }: { durationMs: number }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      accessibilityRole="alert"
      className="items-center"
      style={
        reduced
          ? undefined
          : {
              animationName: RISE,
              animationDuration: 400,
              animationDelay: 150,
              animationTimingFunction: "ease-out",
              animationFillMode: "both",
            }
      }>
      <H2>Time!</H2>
      <BodySm className="mt-1">{formatCountdown(durationMs)} done</BodySm>
    </Animated.View>
  );
}

function Presets({
  durationMs,
  onPick,
  onCustom,
}: {
  durationMs: number;
  onPick: (ms: number) => void;
  onCustom: () => void;
}) {
  const custom = !COUNTDOWN_PRESETS_S.some((s) => s * 1000 === durationMs);
  const chip = (selected: boolean) => ({
    backgroundColor: selected ? "rgba(241,88,37,0.18)" : colors.surface2,
  });
  const chipText = (selected: boolean) => ({
    color: selected ? colors.brandLightOrange : colors.textPrimary,
  });
  return (
    <View className="flex-row flex-wrap justify-center gap-2 px-6">
      {COUNTDOWN_PRESETS_S.map((s) => {
        const selected = s * 1000 === durationMs;
        return (
          <Pressable
            key={s}
            onPress={() => onPick(s * 1000)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className="rounded-full px-3.5 py-2.5"
            style={chip(selected)}>
            <TabLabel style={chipText(selected)}>
              {formatCountdown(s * 1000)}
            </TabLabel>
          </Pressable>
        );
      })}
      <Pressable
        onPress={onCustom}
        accessibilityRole="button"
        accessibilityLabel="Set your own time"
        accessibilityState={{ selected: custom }}
        className="flex-row items-center gap-1.5 rounded-full px-3.5 py-2.5"
        style={chip(custom)}>
        <PencilIcon
          size={12}
          color={custom ? colors.brandLightOrange : colors.textPrimary}
        />
        <TabLabel style={chipText(custom)}>
          {custom ? formatCountdown(durationMs) : "Custom"}
        </TabLabel>
      </Pressable>
    </View>
  );
}

function StopwatchBody({ state }: { state: SessionTimersState }) {
  const sw = state.stopwatch;
  const now = useNow(sw.running, 100);
  const e = elapsedMs(sw, now);
  return (
    <>
      <Ring state={state} visible={isStopwatchActive(sw)}>
        <BigTime>{formatStopwatch(e)}</BigTime>
      </Ring>
      <View className="min-h-24 w-full flex-1 items-center pb-3">
        {sw.laps.length === 0 ? (
          <BodySm>
            {sw.running
              ? "Tap Lap to record a split"
              : "Keeps running when you close it"}
          </BodySm>
        ) : (
          <Laps laps={sw.laps} />
        )}
      </View>
    </>
  );
}

/** Every lap, newest first, scrolling within the space under the ring. A
 * new lap scrolls the list back to the top so it's seen as it lands. */
function Laps({ laps }: { laps: Lap[] }) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const splits = laps.map((l) => l.split);
  const best = splits.length >= 2 ? Math.min(...splits) : null;

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: !reduced });
  }, [laps.length, reduced]);

  return (
    <ScrollView
      ref={scrollRef}
      className="w-full"
      contentContainerStyle={{ paddingHorizontal: 40 }}
      persistentScrollbar
      accessibilityLabel={`${laps.length} laps`}>
      {[...laps].reverse().map((l) => (
        <Animated.View
          key={l.n}
          className="flex-row justify-between border-b py-[7px]"
          style={{
            borderColor: colors.borderSubtle,
            ...(reduced
              ? null
              : {
                  animationName: RISE,
                  animationDuration: 260,
                  animationTimingFunction: "ease-out",
                }),
          }}>
          <BodySm>Lap {l.n}</BodySm>
          <TabLabel
            style={{
              color: l.split === best ? BEST_LAP_GREEN : colors.textPrimary,
              fontVariant: ["tabular-nums"],
            }}>
            {formatStopwatch(l.split)}
          </TabLabel>
        </Animated.View>
      ))}
    </ScrollView>
  );
}

function Controls({
  tab,
  state,
  timers,
  bottomInset,
}: {
  tab: TimerTab;
  state: SessionTimersState;
  timers: SessionTimers;
  bottomInset: number;
}) {
  const cdTab = tab === "countdown";
  const cd = state.countdown;
  const sw = state.stopwatch;
  const running = cdTab ? cd.running : sw.running;
  const idle = cdTab ? !isCountdownActive(cd) : !isStopwatchActive(sw);

  return (
    <View
      className="flex-row items-center justify-center gap-7 px-6"
      style={{ paddingBottom: Math.max(bottomInset, 12) + 16 }}>
      <RoundButton
        size={60}
        label="Reset"
        disabled={idle}
        onPress={cdTab ? timers.resetCountdown : timers.resetStopwatch}>
        <TabLabel>Reset</TabLabel>
      </RoundButton>
      {cdTab && cd.done ? (
        <RoundButton
          size={84}
          primary
          label="Restart"
          onPress={timers.toggleCountdown}>
          <TabLabel>Restart</TabLabel>
        </RoundButton>
      ) : (
        <RoundButton
          size={84}
          primary
          label={running ? "Pause" : "Start"}
          onPress={cdTab ? timers.toggleCountdown : timers.toggleStopwatch}>
          {running ? (
            <PauseIcon size={26} color="#fff" />
          ) : (
            <PlayIcon size={22} color="#fff" />
          )}
        </RoundButton>
      )}
      {cdTab ? (
        <RoundButton
          size={60}
          label="Add 15 seconds"
          disabled={idle}
          onPress={() => timers.addCountdownTime(15_000)}>
          <TabLabel>+15s</TabLabel>
        </RoundButton>
      ) : (
        <RoundButton
          size={60}
          label="Lap"
          disabled={!sw.running}
          onPress={timers.lap}>
          <TabLabel>Lap</TabLabel>
        </RoundButton>
      )}
    </View>
  );
}
