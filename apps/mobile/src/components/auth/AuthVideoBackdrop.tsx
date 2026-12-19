import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  CSS_EASE_OUT,
  D_DARK_MS,
  D_VIDEO_FOCUS_MS,
  LAUNCH_BG,
  SETTLE_EASE,
} from "@/src/constants/launch";
import { colors } from "@/src/constants/theme";
import { useLaunchStore } from "@/src/stores/launch.store";

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

const HERO_VIDEO = require("../../../assets/videos/hero.mp4");

/** How long the video takes to blur and darken (or clear) between the
 * splash and sign in. The video pauses once it has. */
const FADE_MS = 700;
const BLUR_INTENSITY = 40;
/** iOS only. On Android a blur over video needs a TextureView inside a
 * BlurTargetView, and that drew the video hugely zoomed and pixelated over
 * the whole screen, hiding everything on it; there the dark layer does the
 * work alone. */
const CAN_BLUR = Platform.OS === "ios";
const DIM = CAN_BLUR ? 0.7 : 0.88;
/** How blurred the video starts on a cold launch, before it comes into
 * focus (the design's 24px). */
const LAUNCH_BLUR_INTENSITY = 60;

/** Shaped for the splash: light at the top behind the logo, solid by the
 * time it reaches the message and the Sign in button. */
const GRADIENT = {
  colors: [
    "rgba(26,23,24,0.6)",
    "rgba(26,23,24,0.1)",
    "rgba(26,23,24,0.2)",
    "rgba(26,23,24,0.82)",
    colors.surface,
  ],
  locations: [0, 0.16, 0.34, 0.56, 0.8],
} as const;

/**
 * Cold launch: the video starts dark and heavily blurred under the launch
 * screen, and when the launch reveals, the dark lifts as it comes into focus
 * (Launch Animation D). Read once: a later mount (after signing out) starts
 * clear.
 */
function useLaunchFocus(reducedMotion: boolean) {
  const phase = useLaunchStore((s) => s.phase);
  const markVideoReady = useLaunchStore((s) => s.markVideoReady);
  const start = useLaunchStore.getState().phase === "done" ? 0 : 1;
  const launching = useSharedValue(start);
  const launchBlur = useSharedValue(start);

  useEffect(() => {
    if (phase === "cover") return;
    const instant = reducedMotion || phase === "done";
    launching.value = withTiming(0, {
      duration: instant ? 0 : D_DARK_MS,
      easing: CSS_EASE_OUT,
    });
    launchBlur.value = withTiming(0, {
      duration: instant ? 0 : D_VIDEO_FOCUS_MS,
      easing: SETTLE_EASE,
    });
  }, [phase, reducedMotion, launching, launchBlur]);

  const launchDarkStyle = useAnimatedStyle(() => ({
    opacity: launching.value,
  }));
  return { launchBlur, launchDarkStyle, markVideoReady };
}

/**
 * The looping, muted hero video behind the splash and sign in. On sign in
 * (`dimmed`) it blurs and darkens, then pauses once the fade ends; back on the
 * splash it clears and plays again. Under reduced motion it holds its first
 * frame and changes without fading.
 *
 * On a cold launch it starts under the launch screen's dark and blurred
 * (useLaunchFocus).
 */
export function AuthVideoBackdrop({ dimmed }: { dimmed: boolean }) {
  const reducedMotion = useReducedMotion();
  const player = useVideoPlayer(HERO_VIDEO, (p) => {
    p.loop = true;
    p.muted = true;
  });

  const progress = useSharedValue(dimmed ? 1 : 0);

  const { launchBlur, launchDarkStyle, markVideoReady } =
    useLaunchFocus(reducedMotion);

  useEffect(() => {
    const duration = reducedMotion ? 0 : FADE_MS;
    progress.value = withTiming(dimmed ? 1 : 0, {
      duration,
      easing: Easing.out(Easing.quad),
    });
    if (!dimmed) {
      if (!reducedMotion) player.play();
      return;
    }
    const t = setTimeout(() => player.pause(), duration);
    return () => clearTimeout(t);
  }, [dimmed, reducedMotion, player, progress]);

  // expo-video pauses every player when the app backgrounds (app switch,
  // lock, a full notification shade) and never resumes it, so play again on
  // return while the splash is showing.
  useEffect(() => {
    if (dimmed || reducedMotion) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") player.play();
    });
    return () => sub.remove();
  }, [dimmed, reducedMotion, player]);

  const blurProps = useAnimatedProps(() => ({
    intensity: Math.max(
      progress.value * BLUR_INTENSITY,
      launchBlur.value * LAUNCH_BLUR_INTENSITY,
    ),
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <VideoView
        player={player}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        onFirstFrameRender={markVideoReady}
        // Scaled up a touch on iOS so the blur's soft edges fall off-screen.
        style={[
          StyleSheet.absoluteFill,
          CAN_BLUR ? { transform: [{ scale: 1.08 }] } : null,
        ]}
      />
      {CAN_BLUR ? (
        <AnimatedBlurView
          tint="dark"
          animatedProps={blurProps}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <LinearGradient
        colors={GRADIENT.colors}
        locations={GRADIENT.locations}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: `rgba(26,23,24,${DIM})` },
          dimStyle,
        ]}
      />
      {/* The launch screen's dark, matching it exactly, until it lifts. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: LAUNCH_BG },
          launchDarkStyle,
        ]}
      />
    </View>
  );
}
