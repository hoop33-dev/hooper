import { useEffect } from "react";
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import {
  CSS_EASE_OUT,
  D_BADGE_MS,
  D_REST_AT_MS,
  D_REST_DRIFT,
  D_REST_DRIFT_MS,
  D_REST_FADE_MS,
  SETTLE_EASE,
} from "@/src/constants/launch";
import { useLaunchStore } from "@/src/stores/launch.store";

/**
 * How a piece of the splash comes in on a cold launch (Launch Animation D):
 * hidden under the launch screen, then fading in with a short upward drift
 * `delayMs` after the rest starts, while the badge is still flying up.
 * Shown as normal once the launch is done (e.g. after signing out).
 */
export function useLaunchEntrance(delayMs: number) {
  const reducedMotion = useReducedMotion();
  const phase = useLaunchStore((s) => s.phase);
  const shownAtMount = useLaunchStore.getState().phase === "done";
  const opacity = useSharedValue(shownAtMount ? 1 : 0);
  const drift = useSharedValue(shownAtMount ? 0 : D_REST_DRIFT);

  useEffect(() => {
    if (phase === "cover") return;
    const instant = reducedMotion || phase === "done";
    const at = D_REST_AT_MS + delayMs;
    opacity.value = instant
      ? 1
      : withDelay(
          at,
          withTiming(1, { duration: D_REST_FADE_MS, easing: CSS_EASE_OUT }),
        );
    drift.value = instant
      ? 0
      : withDelay(
          at,
          withTiming(0, { duration: D_REST_DRIFT_MS, easing: SETTLE_EASE }),
        );
    // Starts once, when the reveal does; `done` only snaps it if the reveal
    // was skipped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === "cover"]);

  return useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: drift.value }],
  }));
}

/**
 * The splash's logo on a cold launch: hidden while the launch badge flies up
 * into its spot, then shown the moment the badge lands, so the hand-off is
 * invisible. If the launch didn't fly the badge, it comes in with the rest.
 */
export function useLaunchLogo() {
  const reducedMotion = useReducedMotion();
  const phase = useLaunchStore((s) => s.phase);
  const style = useLaunchStore((s) => s.style);
  const shownAtMount = useLaunchStore.getState().phase === "done";
  const opacity = useSharedValue(shownAtMount ? 1 : 0);

  useEffect(() => {
    if (phase === "cover") return;
    if (reducedMotion || phase === "done") opacity.value = 1;
    // Lands with the badge, which hides a moment later, so there's never a
    // frame without one.
    else if (style === "splash")
      opacity.value = withDelay(D_BADGE_MS, withTiming(1, { duration: 0 }));
    else
      opacity.value = withDelay(
        D_REST_AT_MS,
        withTiming(1, { duration: D_REST_FADE_MS, easing: CSS_EASE_OUT }),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === "cover"]);

  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}
