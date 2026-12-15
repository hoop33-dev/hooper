import { BodySm, H1, ScreenTitle, TabLabel } from "@/src/components/ui";
import { BlurBackdrop } from "@/src/components/ui/BlurBackdrop";
import { colors } from "@/src/constants/theme";
import {
  formatSessionTime,
  sessionActiveSeconds,
} from "@/src/lib/sessionTimers";
import type { SessionCompletionRow } from "@hooper/db";
import type { RefObject } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { PlayIcon } from "./icons";
import { RoundButton } from "./RoundButton";

const RING = 240;
const R = 104;
const CIRC = 2 * Math.PI * R;

/** The paused time breathes, like a paused timer, so it doesn't read as
 * running. */
const BLINK = {
  "0%": { opacity: 1 },
  "50%": { opacity: 0.35 },
  "100%": { opacity: 1 },
};

type PauseOverlayProps = {
  sessionName: string;
  completion: SessionCompletionRow;
  doneSets: number;
  totalSets: number;
  onResume: () => void;
  /** Opens the usual "Exit session?" check. */
  onEnd: () => void;
  /** The player content behind, which the backdrop blurs. */
  blurTarget: RefObject<View | null>;
};

/**
 * The paused workout, in the full-screen timer's look: the same ring, here
 * filled to how much of the session is done, around the time trained so far,
 * with the same round End / Resume buttons underneath.
 */
export function PauseOverlay({
  sessionName,
  completion,
  doneSets,
  totalSets,
  onResume,
  onEnd,
  blurTarget,
}: PauseOverlayProps) {
  const insets = useSafeAreaInsets();
  const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
  const time = formatSessionTime(sessionActiveSeconds(completion, Date.now()));

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <BlurBackdrop blurTarget={blurTarget} />
      <Animated.View
        entering={FadeIn.duration(220)}
        style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 8 }]}>
        <View className="px-5">
          <ScreenTitle accessibilityRole="header">Paused</ScreenTitle>
        </View>
        <View className="flex-1 items-center justify-center pb-5">
          <ProgressRing pct={pct} time={time} />
          <ScreenTitle className="px-8 text-center">{sessionName}</ScreenTitle>
          <BodySm className="mt-1.5">
            <TabLabel style={{ color: colors.brandLightOrange }}>
              {pct}%
            </TabLabel>
            {` · ${doneSets} of ${totalSets} sets`}
          </BodySm>
        </View>
        <View
          className="flex-row items-center justify-center gap-7 px-6"
          style={{ paddingBottom: Math.max(insets.bottom, 12) + 30 }}>
          <RoundButton size={60} label="End session" onPress={onEnd}>
            <TabLabel>End</TabLabel>
          </RoundButton>
          <RoundButton
            size={84}
            primary
            label="Resume workout"
            onPress={onResume}>
            <PlayIcon size={24} color="#fff" />
          </RoundButton>
          {/* Balances End so Resume sits in the middle. */}
          <View style={{ width: 60 }} />
        </View>
      </Animated.View>
    </View>
  );
}

/** How much of the session is done, around the time trained so far. */
function ProgressRing({ pct, time }: { pct: number; time: string }) {
  const reduced = useReducedMotion();
  return (
    <View style={{ width: RING, height: RING, marginBottom: 26 }}>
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
        {pct > 0 ? (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={R}
            fill="none"
            stroke={colors.brandOrange}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - pct / 100)}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        ) : null}
      </Svg>
      <View
        style={StyleSheet.absoluteFill}
        className="items-center justify-center"
        accessible
        accessibilityLabel={`${time} so far`}>
        <Animated.View
          style={
            reduced
              ? undefined
              : {
                  animationName: BLINK,
                  animationDuration: 1600,
                  animationIterationCount: "infinite",
                  animationTimingFunction: "ease-in-out",
                }
          }>
          <H1
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ maxWidth: 190, fontVariant: ["tabular-nums"] }}>
            {time}
          </H1>
        </Animated.View>
        <BodySm className="mt-1.5">time so far</BodySm>
      </View>
    </View>
  );
}
