import { colors } from "@/src/constants/theme";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { type CSSAnimationKeyframes } from "react-native-reanimated";

const PALETTE = [
  colors.brandOrange,
  colors.brandLightOrange,
  "#FFFFFF",
  colors.success,
  "#4A7FD4",
  "#F6C85F",
];

const DURATION_MS = 2300;
const FADE_START_MS = 1600;
const FRAME_MS = 1000 / 60;
const FRAMES = Math.round(DURATION_MS / FRAME_MS);
/** Samples along each path — straight lines between them read as a smooth
 * arc at this speed. */
const KEYFRAMES = 12;

type Particle = {
  width: number;
  height: number;
  round: boolean;
  color: string;
  keyframes: CSSAnimationKeyframes;
};

/** One piece's flight, simulated once at 60fps (launch up and outwards,
 * air drag, gravity, spin, fading out at the end) and handed to the native
 * side as keyframes — so the whole burst animates off the JS thread, with
 * no per-piece animation hooks to mount. */
function makeParticle(): Particle {
  const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
  const speed = 6 + Math.random() * 9;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  let x = 0;
  let y = 0;
  let rotation = Math.random() * 6;
  const spin = (Math.random() - 0.5) * 0.4;

  const keyframes: CSSAnimationKeyframes = {};
  for (let frame = 0, k = 0; frame <= FRAMES; frame++) {
    if (frame === Math.round((k * FRAMES) / KEYFRAMES)) {
      const elapsed = frame * FRAME_MS;
      keyframes[`${Math.round((k / KEYFRAMES) * 100)}%`] = {
        opacity: Math.max(0, 1 - Math.max(0, elapsed - FADE_START_MS) / 600),
        transform: [
          { translateX: x },
          { translateY: y },
          { rotate: `${Math.round((rotation * 180) / Math.PI)}deg` },
        ],
      };
      k++;
    }
    vx *= 0.985;
    vy = vy * 0.985 + 0.32;
    x += vx;
    y += vy;
    rotation += spin;
  }

  const round = Math.random() < 0.3;
  return {
    width: 5 + Math.random() * 6,
    height: round ? 0 : 8 + Math.random() * 8,
    round,
    color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
    keyframes,
  };
}

/** A one-shot burst of brand-coloured confetti from `origin` (coordinates
 * within the parent, which it fills). It fires when `running` turns true
 * (or on mount, by default) and ends invisible after ~2.3s. Mounting 70
 * keyframe animations takes a few frames, so to fire on cue, mount it early
 * with `running={false}` — hidden and paused — and flip it. Skip it under
 * reduced motion. */
export function Confetti({
  origin,
  count = 70,
  running = true,
}: {
  origin: { x: number; y: number };
  count?: number;
  running?: boolean;
}) {
  const particles = useMemo(
    () => Array.from({ length: count }, makeParticle),
    [count],
  );
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: running ? 1 : 0 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {particles.map((p, i) => {
        const height = p.round ? p.width : p.height;
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: origin.x - p.width / 2,
              top: origin.y - height / 2,
              width: p.width,
              height,
              borderRadius: p.round ? p.width / 2 : 1,
              backgroundColor: p.color,
              opacity: 0,
              animationName: p.keyframes,
              animationDuration: DURATION_MS,
              animationTimingFunction: "linear",
              animationFillMode: "forwards",
              animationPlayState: running ? "running" : "paused",
            }}
          />
        );
      })}
    </View>
  );
}
