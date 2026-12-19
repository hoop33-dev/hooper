import { useRef } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Body, Button, Carousel, Display, Label } from "@/src/components/ui";
import { D_REST_STAGGER_MS } from "@/src/constants/launch";
import { shadows } from "@/src/constants/theme";
import {
  useLaunchEntrance,
  useLaunchLogo,
} from "@/src/hooks/useLaunchEntrance";
import { useLaunchStore } from "@/src/stores/launch.store";

import { HooperWordmark, NoAccountNote } from "./AuthShared";

type Slide = {
  id: string;
  label: string;
  headline: string;
  body: string;
};

const SLIDES: Slide[] = [
  {
    id: "train-smart",
    label: "Train smart",
    headline: "Your court.\nYour rules.",
    body: "Structured programs built by your coach, delivered straight to your pocket.",
  },
  {
    id: "coach-connect",
    label: "Coach connect",
    headline: "Your team.\nYour programs.",
    body: "Coaches build, assign and track. Athletes execute. The loop closes in real time.",
  },
  {
    id: "track-progress",
    label: "Track progress",
    headline: "Numbers\ndon't lie.",
    body: "Every set, every rep, every session, logged so you can see the gains.",
  },
];

const SIDE_PADDING = 24;

/** Android draws each headline line at this line height (54 × 1.4): tall
 * enough that the half-leading below the baseline holds Barlow Black's
 * descenders. At Display's own 1.05, Android (which, like CSS, splits the
 * leading above and below) leaves ~6px under the baseline and clips the g in
 * "programs", and a text view can't draw outside its box. */
const ANDROID_LINE_HEIGHT = 54 * 1.4;
/** Shifts that put each baseline back where Display's 1.05 puts it: the
 * taller line adds ~10px above the first baseline, the lines sit 54 × 1.05
 * apart, and the last line's box ends ~10px lower. */
const ANDROID_FIRST_LINE_SHIFT = -10;
const ANDROID_NEXT_LINE_SHIFT = 54 * 1.05 - ANDROID_LINE_HEIGHT;
const HEADLINE_GAP = 14;

/** A slide's headline. On Android, one text per line, each tall enough for
 * its descenders and overlapped to the design's tight leading. */
function Headline({ text }: { text: string }) {
  if (Platform.OS !== "android") {
    return <Display className="mb-3.5">{text}</Display>;
  }
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={text.replace(/\n/g, " ")}
      style={{ marginBottom: HEADLINE_GAP - 10 }}>
      {text.split("\n").map((line, i) => (
        <Display
          key={i}
          style={{
            lineHeight: ANDROID_LINE_HEIGHT,
            marginTop:
              i === 0 ? ANDROID_FIRST_LINE_SHIFT : ANDROID_NEXT_LINE_SHIFT,
          }}>
          {line}
        </Display>
      ))}
    </View>
  );
}

/** The splash over the playing video: the wordmark up top, then the
 * rotating messages, left-aligned, above one Sign in button. On a cold
 * launch the launch badge flies into the logo and the rest comes in under
 * it (Launch Animation D). */
export function SplashContent({ onSignIn }: { onSignIn: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const logoRef = useRef<View>(null);
  const setLogoRect = useLaunchStore((s) => s.setLogoRect);
  const logoStyle = useLaunchLogo();
  const wordmarkStyle = useLaunchEntrance(D_REST_STAGGER_MS[0]);
  const messageStyle = useLaunchEntrance(D_REST_STAGGER_MS[1]);
  const signInStyle = useLaunchEntrance(D_REST_STAGGER_MS[2]);

  // Tell the launch where the logo sits, for the badge to fly to.
  function measureLogo() {
    if (useLaunchStore.getState().phase !== "cover") return;
    logoRef.current?.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setLogoRect({ x, y, width: w, height: h });
    });
  }

  return (
    <View
      className="flex-1"
      style={{
        paddingTop: insets.top,
        paddingBottom: Math.max(insets.bottom, 16) + 4,
      }}>
      <View className="items-center pt-2.5">
        <HooperWordmark
          logoRef={logoRef}
          onLogoLayout={measureLogo}
          logoStyle={logoStyle}
          wordmarkStyle={wordmarkStyle}
        />
      </View>

      <View className="flex-1" />

      <Animated.View className="mb-6 px-6" style={messageStyle}>
        <Carousel
          items={SLIDES}
          width={width - SIDE_PADDING * 2}
          autoAdvanceMs={4500}
          dotsAlign="start"
          renderItem={(slide) => (
            <View>
              <Label className="text-brand-light-orange mb-2.5">
                {slide.label}
              </Label>
              <Headline text={slide.headline} />
              <Body className="max-w-[300px]">{slide.body}</Body>
            </View>
          )}
        />
      </Animated.View>

      <Animated.View
        className="px-6"
        style={signInStyle}
        // Fade it as one picture, or Android shows the button's glow (an
        // elevation shadow) through it as a dark box.
        needsOffscreenAlphaCompositing>
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          style={shadows.orangeGlow}
          onPress={onSignIn}>
          Sign in
        </Button>
        <NoAccountNote />
      </Animated.View>
    </View>
  );
}
