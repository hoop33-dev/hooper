import { BlurView } from "expo-blur";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import {
  APP_SETTLE_MS,
  BADGE_EASE,
  CSS_EASE_IN,
  CSS_EASE_OUT,
  D_BADGE_MS,
  D_DONE_MS,
  D_LOGO_LANDS_MS,
  E_BADGE_FADE_MS,
  E_BADGE_SCALE,
  E_BADGE_SHRINK_MS,
  E_DARK_MS,
  E_DONE_MS,
  E_FOCUS_DELAY_MS,
  E_FOCUS_MS,
  LAUNCH_BADGE_HEIGHT,
  LAUNCH_BG,
  LAUNCH_MAX_HOLD_MS,
  LOGO_ASPECT,
  VIDEO_WAIT_MS,
} from "@/src/constants/launch";
import { type LaunchTarget, useLaunchStore } from "@/src/stores/launch.store";

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

const BADGE = require("../../../assets/images/logo-launch.png");

/** The home comes into focus from a blur on iOS only: expo-blur over app
 * content isn't reliable on Android, where the dark lifting does it alone. */
const CAN_BLUR = Platform.OS === "ios";
const FOCUS_BLUR_INTENSITY = 30;

/** Hide the native splash even if the badge never reports loading. */
const SPLASH_HIDE_FALLBACK_MS = 800;

type Rect = { x: number; y: number; width: number; height: number };

async function hideNativeSplash() {
  try {
    await SplashScreen.hideAsync();
  } catch {
    // Already hidden.
  }
}

/** Swaps the native splash for the overlay once it's drawn, badge and all. */
function useNativeSplashHandoff() {
  const [laidOut, setLaidOut] = useState(false);
  const [badgeLoaded, setBadgeLoaded] = useState(false);
  useEffect(() => {
    if (laidOut && badgeLoaded) void hideNativeSplash();
  }, [laidOut, badgeLoaded]);
  useEffect(() => {
    const t = setTimeout(hideNativeSplash, SPLASH_HIDE_FALLBACK_MS);
    return () => clearTimeout(t);
  }, []);
  return {
    onLaidOut: () => setLaidOut(true),
    onBadgeLoaded: () => setBadgeLoaded(true),
  };
}

/**
 * Starts the reveal once the destination is up. The splash also waits
 * (briefly) for its logo's spot and the video's first frame; the app waits
 * out the root stack's fade from / to the role's home. Never holds the launch
 * screen longer than LAUNCH_MAX_HOLD_MS, whatever hasn't reported in.
 */
function useRevealTrigger(target: LaunchTarget) {
  const phase = useLaunchStore((s) => s.phase);
  const ready = useLaunchStore((s) => !!s.ready[target]);
  const hasLogo = useLaunchStore((s) => !!s.logoRect);
  const videoReady = useLaunchStore((s) => s.videoReady);
  const startReveal = useLaunchStore((s) => s.startReveal);

  useEffect(() => {
    const t = setTimeout(() => {
      const s = useLaunchStore.getState();
      s.startReveal(target === "splash" && s.logoRect ? "splash" : "fade");
    }, LAUNCH_MAX_HOLD_MS);
    return () => clearTimeout(t);
    // From mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "cover" || !ready) return;
    if (target !== "splash") {
      const t = setTimeout(() => startReveal("fade"), APP_SETTLE_MS);
      return () => clearTimeout(t);
    }
    if (!hasLogo) return;
    if (videoReady) {
      startReveal("splash");
      return;
    }
    const t = setTimeout(() => startReveal("splash"), VIDEO_WAIT_MS);
    return () => clearTimeout(t);
  }, [phase, ready, target, hasLogo, videoReady, startReveal]);
}

/** Plays the reveal: D flies the badge into the splash's logo, E lifts the
 * dark and shrinks the badge away as the screen comes into focus. */
function useRevealAnimation(frame: Rect | null) {
  const reducedMotion = useReducedMotion();
  const phase = useLaunchStore((s) => s.phase);
  const style = useLaunchStore((s) => s.style);
  const finish = useLaunchStore((s) => s.finish);

  const dark = useSharedValue(1);
  const focusBlur = useSharedValue(1);
  const badgeOpacity = useSharedValue(1);
  const badgeX = useSharedValue(0);
  const badgeY = useSharedValue(0);
  const badgeScale = useSharedValue(1);

  useEffect(() => {
    if (phase !== "reveal") return;
    if (reducedMotion) {
      finish();
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    const rect = useLaunchStore.getState().logoRect;
    if (style === "splash" && rect && frame) {
      // The splash draws its own dark over the video, identical to this
      // one, and lifts it as the video comes into focus; this one steps
      // aside at once so the badge can fly over the splash.
      dark.value = 0;
      focusBlur.value = 0;
      const move = { duration: D_BADGE_MS, easing: BADGE_EASE };
      const cx = frame.x + frame.width / 2;
      const cy = frame.y + frame.height / 2;
      badgeX.value = withTiming(rect.x + rect.width / 2 - cx, move);
      badgeY.value = withTiming(rect.y + rect.height / 2 - cy, move);
      badgeScale.value = withTiming(rect.height / LAUNCH_BADGE_HEIGHT, move);
      // The splash's own logo shows as the badge lands (useLaunchLogo);
      // the badge goes just after, so there's never a frame without one.
      timers.push(
        setTimeout(() => {
          badgeOpacity.value = 0;
        }, D_LOGO_LANDS_MS),
      );
      timers.push(setTimeout(finish, D_DONE_MS));
    } else {
      dark.value = withTiming(0, { duration: E_DARK_MS, easing: CSS_EASE_OUT });
      focusBlur.value = withDelay(
        E_FOCUS_DELAY_MS,
        withTiming(0, { duration: E_FOCUS_MS, easing: CSS_EASE_OUT }),
      );
      badgeOpacity.value = withTiming(0, {
        duration: E_BADGE_FADE_MS,
        easing: CSS_EASE_IN,
      });
      badgeScale.value = withTiming(E_BADGE_SCALE, {
        duration: E_BADGE_SHRINK_MS,
        easing: BADGE_EASE,
      });
      timers.push(setTimeout(finish, E_DONE_MS));
    }
    return () => timers.forEach(clearTimeout);
    // Runs once, as the reveal starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return {
    darkStyle: useAnimatedStyle(() => ({ opacity: dark.value })),
    blurProps: useAnimatedProps(() => ({
      intensity: focusBlur.value * FOCUS_BLUR_INTENSITY,
    })),
    badgeStyle: useAnimatedStyle(() => ({
      opacity: badgeOpacity.value,
      transform: [
        { translateX: badgeX.value },
        { translateY: badgeY.value },
        { scale: badgeScale.value },
      ],
    })),
  };
}

/**
 * The launch screen, drawn in JS so it can animate: the Hoop33 badge on the
 * app's dark, matching the native splash exactly (which hides once this is
 * up). When the screen the launch lands on has mounted under it, it plays one
 * of the Launch Animation designs:
 *
 * - D (signed out, onto the splash): the badge shrinks and glides up into the
 *   splash's logo while the splash brings the video into focus and its
 *   message and Sign in in (see AuthVideoBackdrop and SplashContent).
 * - E (signed in, or anywhere else): the dark lifts and the badge shrinks
 *   away as the screen comes into focus.
 *
 * Plays once per run; under reduced motion it just goes.
 */
export function LaunchOverlay({ target }: { target: LaunchTarget }) {
  const phase = useLaunchStore((s) => s.phase);
  const style = useLaunchStore((s) => s.style);
  const root = useRef<View>(null);
  const [frame, setFrame] = useState<Rect | null>(null);

  const { onLaidOut, onBadgeLoaded } = useNativeSplashHandoff();
  useRevealTrigger(target);
  const { darkStyle, blurProps, badgeStyle } = useRevealAnimation(frame);

  if (phase === "done") return null;

  return (
    <View
      ref={root}
      // Nothing under it is meant to be tapped until it starts to go.
      pointerEvents={phase === "cover" ? "auto" : "none"}
      style={[StyleSheet.absoluteFill, styles.center]}
      onLayout={() => {
        onLaidOut();
        root.current?.measureInWindow((x, y, width, height) =>
          setFrame({ x, y, width, height }),
        );
      }}>
      {CAN_BLUR && style !== "splash" ? (
        <AnimatedBlurView
          tint="dark"
          animatedProps={blurProps}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.dark, darkStyle]}
      />
      <Animated.Image
        source={BADGE}
        onLoad={onBadgeLoaded}
        accessibilityIgnoresInvertColors
        style={[styles.badge, badgeStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", zIndex: 100 },
  dark: { backgroundColor: LAUNCH_BG },
  badge: {
    height: LAUNCH_BADGE_HEIGHT,
    width: LAUNCH_BADGE_HEIGHT * LOGO_ASPECT,
    resizeMode: "contain",
  },
});
