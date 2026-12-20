import type { ComponentProps, Ref } from "react";
import { type LayoutChangeEvent, View } from "react-native";
import Animated from "react-native-reanimated";

import { BodySm, Logo, Wordmark } from "@/src/components/ui";

const LOGO_HEIGHT = 43;
/** The logo PNG's own proportions (10170 × 11929). */
const LOGO_WIDTH = LOGO_HEIGHT * (10170 / 11929);

type AnimatedStyle = ComponentProps<typeof Animated.View>["style"];

/** The Hoop33 badge with HOOPER beside it, at the top of the splash. The
 * launch animation measures the badge (`logoRef`, `onLogoLayout`) to fly
 * into it, and brings each half in on its own (`logoStyle`,
 * `wordmarkStyle`). */
export function HooperWordmark({
  logoRef,
  onLogoLayout,
  logoStyle,
  wordmarkStyle,
}: {
  logoRef?: Ref<View>;
  onLogoLayout?: (e: LayoutChangeEvent) => void;
  logoStyle?: AnimatedStyle;
  wordmarkStyle?: AnimatedStyle;
}) {
  return (
    <View className="flex-row items-center gap-[11px]">
      <View ref={logoRef} onLayout={onLogoLayout}>
        <Animated.View style={logoStyle}>
          <Logo
            height={LOGO_HEIGHT}
            // Sized both ways: in a row, the aspect ratio alone can leave it
            // at the image's full size.
            style={{ width: LOGO_WIDTH }}
            accessibilityLabel="Hoop33"
          />
        </Animated.View>
      </View>
      <Animated.View style={wordmarkStyle}>
        <Wordmark>HOOPER</Wordmark>
      </Animated.View>
    </View>
  );
}

/** Under the Sign in buttons: there's no sign-up in the app. */
export function NoAccountNote() {
  return (
    <BodySm className="mt-4 text-center">
      New to Hooper? Your coach will send you an invite.
    </BodySm>
  );
}
