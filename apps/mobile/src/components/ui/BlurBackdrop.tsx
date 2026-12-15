import { BlurView } from "expo-blur";
import { useEffect, type RefObject } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { easing } from "@/src/constants/theme";

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);

const INTENSITY = 50;
/** Android only blurs on API 31+ (older devices fall back to a plain tint,
 * too slow otherwise), so there the dark layer has to do all the work. */
const CAN_BLUR = Platform.OS !== "android" || Number(Platform.Version) >= 31;
const DARK = CAN_BLUR ? "rgba(26,23,24,0.6)" : "rgba(26,23,24,0.94)";

/**
 * A full-screen dark, blurred backdrop for an overlay (the pause screen,
 * the session timer): what's underneath stays faintly visible but out of
 * focus. The blur eases in on mount — animating its intensity, not an
 * ancestor's opacity, which iOS can't blur through.
 *
 * On Android a blur only sees content inside a `BlurTargetView`; pass that
 * view's ref as `blurTarget`, and render this backdrop outside it.
 */
export function BlurBackdrop({
  blurTarget,
}: {
  blurTarget: RefObject<View | null>;
}) {
  const intensity = useSharedValue(0);
  useEffect(() => {
    intensity.value = withTiming(INTENSITY, { duration: easing.base });
  }, [intensity]);
  const animatedProps = useAnimatedProps(() => ({
    intensity: intensity.value,
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {CAN_BLUR ? (
        <AnimatedBlurView
          tint="dark"
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          animatedProps={animatedProps}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {/* A sibling of the blur, not its parent, so fading it is safe. */}
      <Animated.View
        entering={FadeIn.duration(easing.base)}
        style={[StyleSheet.absoluteFill, { backgroundColor: DARK }]}
      />
    </View>
  );
}
