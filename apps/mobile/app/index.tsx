import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { AuthVideoBackdrop } from "@/src/components/auth/AuthVideoBackdrop";
import { SignInSheet } from "@/src/components/auth/SignInSheet";
import { SplashContent } from "@/src/components/auth/SplashContent";
import { useSignInForm } from "@/src/hooks/useSignInForm";
import { warmSignIn } from "@/src/services/auth.service";
import { useLaunchStore } from "@/src/stores/launch.store";

type Screen = "splash" | "signin";

/** Screen change, same timing as Session Complete: the old screen fades out,
 * a short gap, then the new one fades in. */
const SCREEN_OUT = FadeOut.duration(150);
const SCREEN_IN = FadeIn.duration(220).delay(125);

/**
 * The splash and sign in, as one screen over one video so it never restarts
 * between them. Sign in blurs, darkens and pauses the video; Back (or Android
 * back) clears it and plays it again. `?signin=1` opens straight on sign in
 * (the old /login route redirects here).
 */
export default function WelcomeScreen() {
  const { signin } = useLocalSearchParams<{ signin?: string }>();
  const [screen, setScreen] = useState<Screen>(signin ? "signin" : "splash");
  // Held here, not in the sheet: components stay out of the data layer.
  const signInForm = useSignInForm();
  // No fade on the first screen shown, only on changes.
  const changed = useRef(false);

  // Boot the sign-in function now so the Sign in tap doesn't wait on it.
  useEffect(() => {
    warmSignIn();
  }, []);

  // On a cold launch, lets the launch screen know it can reveal (once the
  // splash's logo is measured and the video is ready).
  const markLaunchReady = useLaunchStore((s) => s.markReady);
  useEffect(() => markLaunchReady("splash"), [markLaunchReady]);

  function go(next: Screen) {
    changed.current = true;
    void KeyboardController.dismiss();
    setScreen(next);
  }

  // Android back on sign in returns to the splash rather than leaving. Only
  // while this route is focused: with Forgot password pushed on top, back must
  // pop that route, not swap this hidden screen to the splash.
  useFocusEffect(
    useCallback(() => {
      if (screen !== "signin") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        go("splash");
        return true;
      });
      return () => sub.remove();
    }, [screen]),
  );

  return (
    <View className="bg-surface flex-1">
      <AuthVideoBackdrop dimmed={screen === "signin"} />
      <Animated.View
        key={screen}
        entering={changed.current ? SCREEN_IN : undefined}
        exiting={SCREEN_OUT}
        // Fade the screen as one flattened picture. Otherwise Android fades
        // each view on its own, and a half-transparent button shows its own
        // glow (an elevation shadow) through it as a dark box.
        needsOffscreenAlphaCompositing
        style={StyleSheet.absoluteFill}>
        {screen === "splash" ? (
          <SplashContent onSignIn={() => go("signin")} />
        ) : (
          <SignInSheet form={signInForm} onBack={() => go("splash")} />
        )}
      </Animated.View>
    </View>
  );
}
