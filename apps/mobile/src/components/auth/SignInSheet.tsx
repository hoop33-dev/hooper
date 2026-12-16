import { useRouter } from "expo-router";
import { useRef } from "react";
import {
  ActivityIndicator,
  View,
  type TextInput as RNTextInput,
} from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, {
  Easing,
  interpolate,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BackButton,
  Button,
  Display,
  ErrorBanner,
  ErrorMessage,
  Input,
  Label,
  PasswordInput,
  TextButton,
} from "@/src/components/ui";
import { shadows } from "@/src/constants/theme";
import type { SignInForm } from "@/src/hooks/useSignInForm";

import { NoAccountNote } from "./AuthShared";

/** The heading and sheet rise in together, just after the screen starts
 * fading in. */
const SHEET_ENTERING = SlideInDown.duration(320)
  .delay(180)
  .easing(Easing.bezier(0.16, 1, 0.3, 1));

function SignInFields({ form }: { form: SignInForm }) {
  const passwordRef = useRef<RNTextInput>(null);
  return (
    <View className="gap-4">
      <View>
        <Input
          label="Username"
          tone="sheet"
          value={form.username}
          onChangeText={form.setUsername}
          placeholder="jordan33"
          hasError={!!form.usernameError}
          autoCapitalize="none"
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        {form.usernameError ? (
          <ErrorMessage message={form.usernameError} />
        ) : null}
      </View>

      <PasswordInput
        ref={passwordRef}
        label="Password"
        tone="sheet"
        value={form.password}
        onChangeText={form.setPassword}
        placeholder="Your password"
        error={form.passwordError}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={form.submit}
      />
    </View>
  );
}

/** The big two-line heading's height (Display: 2 lines × 54 × 1.05). */
const HEADING_HEIGHT = 2 * 54 * 1.05;
/** With the keyboard up the heading shrinks to Hero size (28 of 54). */
const HEADING_SCALE_KEYBOARD = 28 / 54;

/** "Sign in / Welcome back." With the keyboard coming up it shrinks toward
 * its bottom-left corner in step with the keyboard, and the label slides
 * down with it, so nothing jumps when the keyboard finishes opening. */
function SignInHeading({ keyboard }: { keyboard: SharedValue<number> }) {
  const headingStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(keyboard.value, [0, 1], [1, HEADING_SCALE_KEYBOARD]),
      },
    ],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          keyboard.value * HEADING_HEIGHT * (1 - HEADING_SCALE_KEYBOARD),
      },
    ],
  }));
  const areaStyle = useAnimatedStyle(() => ({
    paddingBottom: interpolate(keyboard.value, [0, 1], [24, 16]),
  }));

  return (
    <Animated.View
      className="flex-1 justify-end overflow-hidden px-6"
      style={areaStyle}>
      <Animated.View style={labelStyle}>
        <Label className="text-brand-light-orange mb-2.5">Sign in</Label>
      </Animated.View>
      <Animated.View style={[{ transformOrigin: "left bottom" }, headingStyle]}>
        <Display>{"Welcome\nback."}</Display>
      </Animated.View>
    </Animated.View>
  );
}

/** The note under Sign in, folding away (height and fade) as the keyboard
 * comes up. */
function CollapsingNote({ keyboard }: { keyboard: SharedValue<number> }) {
  const naturalHeight = useSharedValue(0);
  const style = useAnimatedStyle(() =>
    naturalHeight.value === 0
      ? {}
      : {
          height: naturalHeight.value * (1 - keyboard.value),
          opacity: interpolate(keyboard.value, [0, 0.5], [1, 0], "clamp"),
        },
  );
  return (
    <Animated.View style={[{ overflow: "hidden" }, style]}>
      <View
        onLayout={(e) => {
          naturalHeight.value = e.nativeEvent.layout.height;
        }}>
        <NoAccountNote />
      </View>
    </Animated.View>
  );
}

/** Sign in over the blurred, paused video: "Welcome back." above a sheet
 * holding the form, rising in together. With the keyboard up the whole screen
 * shrinks to the space above it, the heading shrinking and the note under
 * the button folding away frame by frame with the keyboard, so both fields
 * and Sign in stay in view. */
export function SignInSheet({
  form,
  onBack,
}: {
  /** From `useSignInForm`, held by the screen. */
  form: SignInForm;
  onBack: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { height: keyboardHeight, progress: keyboard } =
    useReanimatedKeyboardAnimation();
  const aboveKeyboard = useAnimatedStyle(() => ({
    paddingBottom: Math.abs(keyboardHeight.value),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    paddingBottom: interpolate(
      keyboard.value,
      [0, 1],
      [insets.bottom + 12, 16],
    ),
  }));

  return (
    <Animated.View className="flex-1" style={aboveKeyboard}>
      <View className="px-6" style={{ paddingTop: insets.top + 18 }}>
        <BackButton label="Back" onPress={onBack} className="mb-0" />
      </View>

      <Animated.View className="flex-1" entering={SHEET_ENTERING}>
        <SignInHeading keyboard={keyboard} />

        <Animated.View
          className="bg-surface-2 rounded-t-[22px] px-6 pt-[22px]"
          style={sheetStyle}>
          {form.submitError ? (
            <View className="mb-4">
              <ErrorBanner message={form.submitError} />
            </View>
          ) : null}

          <SignInFields form={form} />

          <View className="mt-1 mb-4 items-end">
            <TextButton
              tone="brand"
              weight="semibold"
              size={13}
              hitSlop={8}
              onPress={() => router.push("/(auth)/forgot-password")}>
              Forgot password?
            </TextButton>
          </View>

          <Button
            onPress={form.submit}
            disabled={form.isSubmitting}
            size="lg"
            className="w-full"
            style={shadows.orangeGlow}>
            {form.isSubmitting ? <ActivityIndicator color="#fff" /> : "Sign in"}
          </Button>

          <CollapsingNote keyboard={keyboard} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
