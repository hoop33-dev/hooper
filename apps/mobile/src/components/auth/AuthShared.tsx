import { View } from "react-native";

import { BodySm, Logo, Wordmark } from "@/src/components/ui";

const LOGO_HEIGHT = 43;
/** The logo PNG's own proportions (10170 × 11929). */
const LOGO_WIDTH = LOGO_HEIGHT * (10170 / 11929);

/** The Hoop33 badge with HOOPER beside it, at the top of the splash. */
export function HooperWordmark() {
  return (
    <View className="flex-row items-center gap-[11px]">
      <Logo
        height={LOGO_HEIGHT}
        // Sized both ways: in a row, the aspect ratio alone can leave it at
        // the image's full size.
        style={{ width: LOGO_WIDTH }}
        accessibilityLabel="Hoop33"
      />
      <Wordmark>HOOPER</Wordmark>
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
