import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Dimensions, PanResponder, Pressable, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";

const FADE_OUT_MS = 180;
const FADE_IN_MS = 220;
const SHIFT = 16;

type Direction = 1 | -1;

type CarouselSlideProps = {
  active: boolean;
  direction: Direction;
  width: number;
  /** Overlap the previous slide instead of sitting beside it. */
  stacked: boolean;
  children: ReactNode;
};

/**
 * Each slide stays mounted and owns its opacity, so a transition never swaps
 * content inside a view that is mid-fade (which flashed the old slide).
 */
function CarouselSlide({
  active,
  direction,
  width,
  stacked,
  children,
}: CarouselSlideProps) {
  const opacity = useSharedValue(active ? 1 : 0);
  const translateY = useSharedValue(0);

  useEffect(() => {
    scheduleOnUI(() => {
      "worklet";
      if (!active) {
        opacity.value = withTiming(0, { duration: FADE_OUT_MS });
        translateY.value = withTiming(direction * -SHIFT, {
          duration: FADE_OUT_MS,
        });
        return;
      }
      // Wait for the outgoing slide to clear. If this slide was still fading
      // out (a quick swipe back), bring it straight back from where it is.
      const hidden = opacity.value === 0;
      const delay = hidden ? FADE_OUT_MS : 0;
      if (hidden) translateY.value = direction * SHIFT;
      opacity.value = withDelay(delay, withTiming(1, { duration: FADE_IN_MS }));
      translateY.value = withDelay(
        delay,
        withTiming(0, { duration: FADE_IN_MS }),
      );
    });
  }, [active, direction, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      pointerEvents={active ? "auto" : "none"}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
      style={[{ width, marginLeft: stacked ? -width : 0 }, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

type CarouselProps<T> = {
  items: T[];
  /** Render each slide. Receives the item and its index. */
  renderItem: (item: T, index: number) => ReactNode;
  /** ms between auto-advances. Pass 0 to disable auto-advance. */
  autoAdvanceMs?: number;
  /** Show the dot indicator row. */
  showDots?: boolean;
  /** Width of each slide; defaults to screen width. */
  width?: number;
  /** Tailwind classes applied to the outer container. */
  className?: string;
  /** Tailwind classes applied to the dot indicator row. */
  dotsClassName?: string;
  /** Line the dots up under the slide's left edge instead of centring them. */
  dotsAlign?: "center" | "start";
};

export function Carousel<T>({
  items,
  renderItem,
  autoAdvanceMs = 4000,
  showDots = true,
  width: widthProp,
  className = "",
  dotsClassName = "",
  dotsAlign = "center",
}: CarouselProps<T>) {
  const screenWidth = Dimensions.get("window").width;
  const width = widthProp ?? screenWidth;

  const [{ index, direction }, setPosition] = useState<{
    index: number;
    direction: Direction;
  }>({ index: 0, direction: 1 });
  const [paused, setPaused] = useState(false);

  const count = items.length;
  const advance = useCallback(
    (dir: Direction) => {
      if (count <= 1) return;
      setPosition((prev) => ({
        index: (prev.index + dir + count) % count,
        direction: dir,
      }));
    },
    [count],
  );

  // Auto-advance
  useEffect(() => {
    if (!autoAdvanceMs || paused || count <= 1) return;
    const id = setInterval(() => advance(1), autoAdvanceMs);
    return () => clearInterval(id);
    // `index` restarts the countdown whenever the slide changes.
  }, [autoAdvanceMs, paused, advance, count, index]);

  // Keep a ref to advance so the PanResponder (created once) always calls the
  // latest version and never closes over a stale item count.
  const advanceRef = useRef(advance);
  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  // Swipe handling — created once; reads advanceRef for current callback.
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => setPaused(true),
      onPanResponderRelease: (_e, g) => {
        setPaused(false);
        if (g.dx <= -40) advanceRef.current(1);
        else if (g.dx >= 40) advanceRef.current(-1);
      },
      onPanResponderTerminate: () => setPaused(false),
    }),
  ).current;

  if (items.length === 0) return null;

  return (
    <View className={className}>
      {/* Slides overlap via negative margins rather than absolute positioning,
          so the row is always as tall as the tallest slide and the dots stay
          put as slides change. */}
      <View
        {...panResponder.panHandlers}
        className="flex-row items-start"
        style={{ width }}>
        {items.map((item, i) => (
          <CarouselSlide
            key={i}
            active={i === index}
            direction={direction}
            width={width}
            stacked={i > 0}>
            {renderItem(item, i)}
          </CarouselSlide>
        ))}
      </View>

      {showDots && items.length > 1 && (
        <View
          className={`mt-7 flex-row items-center gap-1.5 ${dotsAlign === "start" ? "justify-start" : "justify-center"} ${dotsClassName}`}>
          {items.map((_, i) => (
            <Pressable
              key={i}
              onPress={() => {
                if (i === index) return;
                setPosition({ index: i, direction: i > index ? 1 : -1 });
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Go to slide ${i + 1}`}>
              <View
                className={`h-1.5 rounded-full ${
                  i === index ? "bg-brand-orange w-5" : "w-1.5 bg-white/20"
                }`}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
