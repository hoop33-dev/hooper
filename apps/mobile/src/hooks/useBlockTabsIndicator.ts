import type { LayoutChangeEvent } from "react-native";
import Animated, {
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

// Padding kept between an auto-scrolled-into-view tab and the edge of the
// tab bar's visible area, so it doesn't land flush against it.
const EDGE_PADDING = 16;

/** Matches BlockTabs' contentContainerStyle paddingHorizontal. */
const STRIP_PADDING = 16;

/**
 * Keeps the underline on screen, entirely on the UI thread: every frame the
 * pager moves, the tab strip scrolls (unanimated) just enough to keep the
 * underline's current span — interpolated between the two tabs it's
 * travelling between — inside the visible area. So the strip glides along
 * with the swipe instead of waiting for it to pass halfway and then
 * animating to catch up.
 *
 * Only the pager's position and the tab measurements are tracked — not the
 * strip's own scroll — so an athlete scrolling the tab strip by hand isn't
 * fought; it re-fires when a tab's layout resolves too, which brings an
 * off-screen active tab into view when resuming mid-session.
 */
function useAutoScrollActiveTab(
  scrollX: SharedValue<number>,
  pageWidth: number,
  tabCount: number,
  xs: SharedValue<number[]>,
  widths: SharedValue<number[]>,
  tabScrollX: SharedValue<number>,
  viewportWidth: SharedValue<number>,
  tabsScrollRef: ReturnType<typeof useAnimatedRef<Animated.ScrollView>>,
) {
  useAnimatedReaction(
    () => {
      if (tabCount === 0 || pageWidth === 0 || viewportWidth.value <= 0) {
        return null;
      }
      const span = indicatorSpan(
        scrollX.value / pageWidth,
        tabCount,
        xs,
        widths,
      );
      if (!span) return null;
      const last = tabCount - 1;
      const contentWidth = xs.value[last] + widths.value[last] + STRIP_PADDING;
      return {
        ...span,
        maxScroll: Math.max(0, contentWidth - viewportWidth.value),
      };
    },
    (span) => {
      if (!span) return;
      const viewport = viewportWidth.value;
      const current = tabScrollX.value;
      const lowest = span.x + span.width - viewport + EDGE_PADDING;
      const highest = span.x - EDGE_PADDING;
      const target = Math.min(
        span.maxScroll,
        Math.max(0, Math.min(highest, Math.max(lowest, current))),
      );
      if (Math.abs(target - current) < 0.5) return;
      tabScrollX.value = target;
      scrollTo(tabsScrollRef, target, 0, false);
    },
  );
}

/** The underline's span within the tab strip at pager position `progress`
 * (in pages), or null until both tabs it spans are measured. */
function indicatorSpan(
  progress: number,
  tabCount: number,
  xs: SharedValue<number[]>,
  widths: SharedValue<number[]>,
): { x: number; width: number } | null {
  "worklet";
  const p = Math.min(tabCount - 1, Math.max(0, progress));
  const i0 = Math.floor(p);
  const i1 = Math.min(tabCount - 1, i0 + 1);
  const w0 = widths.value[i0];
  const w1 = widths.value[i1];
  if (w0 < 0 || w1 < 0) return null;
  const frac = p - i0;
  return {
    x: xs.value[i0] + (xs.value[i1] - xs.value[i0]) * frac,
    width: w0 + (w1 - w0) * frac,
  };
}

/**
 * Drives BlockTabs' underline continuously off the block pager's live
 * scroll position (scrollX) — the indicator interpolates between the two
 * adjacent tabs' measured layouts — and keeps the tab strip scrolled so
 * whichever tab is active stays on screen as the pager crosses into it.
 *
 * The active (bold/white) tab text is NOT driven from here — each tab
 * computes its own active state straight from `scrollX` in a UI-thread
 * `useAnimatedStyle` (see BlockTabs.tsx). Routing that through JS state
 * instead — even coalesced to one commit per frame — still costs a JS
 * round trip and a React re-render, which visibly lags the UI-thread-driven
 * underline on a fast swipe. Reading `scrollX` directly has no such lag.
 */
export function useBlockTabsIndicator(
  scrollX: SharedValue<number>,
  pageWidth: number,
  tabCount: number,
) {
  const xs = useSharedValue<number[]>(Array(tabCount).fill(0));
  // -1 marks "not yet measured".
  const widths = useSharedValue<number[]>(Array(tabCount).fill(-1));
  const tabScrollX = useSharedValue(0);
  const viewportWidth = useSharedValue(0);
  const tabsScrollRef = useAnimatedRef<Animated.ScrollView>();

  const onTabsScroll = useAnimatedScrollHandler((e) => {
    tabScrollX.value = e.contentOffset.x;
  });

  function handleTabsLayout(e: LayoutChangeEvent) {
    viewportWidth.value = e.nativeEvent.layout.width;
  }

  // Update each array via .modify() rather than read-copy-write a whole new
  // array or mutate xs.value[index] directly. On the JS thread, reading
  // `.value` round-trips a snapshot copy from the UI thread, so writing a
  // subscript of that snapshot (xs.value[index] = x) mutates a throwaway
  // copy that's never sent back — the underline never appeared, no matter
  // which tab was active. .modify() instead schedules the mutator to run
  // on the UI thread against the real stored array, so the write actually
  // lands and each tab's layout is preserved even when several onLayout
  // calls land in the same batch.
  function handleTabLayout(index: number, e: LayoutChangeEvent) {
    const { x, width } = e.nativeEvent.layout;
    xs.modify((arr) => {
      "worklet";
      arr[index] = x;
      return arr;
    });
    widths.modify((arr) => {
      "worklet";
      arr[index] = width;
      return arr;
    });
  }

  useAutoScrollActiveTab(
    scrollX,
    pageWidth,
    tabCount,
    xs,
    widths,
    tabScrollX,
    viewportWidth,
    tabsScrollRef,
  );

  const indicatorStyle = useAnimatedStyle(() => {
    const span =
      tabCount > 0 && pageWidth > 0
        ? indicatorSpan(scrollX.value / pageWidth, tabCount, xs, widths)
        : null;
    if (!span) return { transform: [{ translateX: 0 }], width: 0 };
    return {
      transform: [{ translateX: span.x - tabScrollX.value }],
      width: span.width,
    };
  });

  return {
    onTabsScroll,
    handleTabsLayout,
    handleTabLayout,
    indicatorStyle,
    tabsScrollRef,
  };
}
