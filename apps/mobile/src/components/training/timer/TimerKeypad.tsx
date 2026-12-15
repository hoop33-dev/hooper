import {
  Button,
  Caption,
  Label,
  Stat,
  TabLabel,
  Title,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import {
  formatCountdown,
  keypadDigitsLabel,
  keypadDigitsToMs,
  pressKeypadKey,
} from "@/src/lib/sessionTimers";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackspaceIcon } from "../icons";

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["00", "0", "del"],
];

/** Sets a custom countdown. Its own digit pad, not the system keyboard, in
 * the look of the session's value editor: digits fill from the right like a
 * microwave (1 → 0:01, 130 → 1:30), so there's no minutes/seconds field to
 * switch between. Shown in-tree over the full-screen timer. */
export function TimerKeypad({
  initialMs,
  onConfirm,
  onClose,
}: {
  initialMs: number;
  onConfirm: (ms: number) => void;
  onClose: () => void;
}) {
  const [digits, setDigits] = useState("");
  const insets = useSafeAreaInsets();
  const total = keypadDigitsToMs(digits);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(180)}
        style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Cancel"
        />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(280)}
        exiting={SlideOutDown.duration(200)}
        accessibilityViewIsModal
        style={[
          styles.card,
          { paddingBottom: Math.max(insets.bottom, 12) + 12 },
        ]}>
        <View style={styles.handle} />
        <View className="mb-2.5 flex-row items-baseline gap-2">
          <Label>Countdown</Label>
          <Caption>type minutes then seconds</Caption>
        </View>
        <View style={styles.display}>
          <Stat
            accessibilityLiveRegion="polite"
            style={{
              color: digits ? colors.textPrimary : colors.textTertiary,
              fontVariant: ["tabular-nums"],
            }}>
            {digits ? keypadDigitsLabel(digits) : formatCountdown(initialMs)}
          </Stat>
          <TabLabel className="text-text-secondary">min : sec</TabLabel>
        </View>
        <KeyGrid onKey={(k) => setDigits((d) => pressKeypadKey(d, k))} />
        <Button
          variant="primary"
          size="lg"
          onPress={() => (total > 0 ? onConfirm(total) : onClose())}>
          {total > 0 ? `Set ${formatCountdown(total)}` : "Done"}
        </Button>
      </Animated.View>
    </View>
  );
}

function KeyGrid({ onKey }: { onKey: (key: string) => void }) {
  return (
    <View style={styles.grid}>
      {KEY_ROWS.map((row) => (
        <View key={row.join()} style={styles.row}>
          {row.map((k) => (
            <Pressable
              key={k}
              onPress={() => onKey(k)}
              accessibilityRole="button"
              accessibilityLabel={k === "del" ? "Delete" : k}
              style={({ pressed }) => [
                styles.key,
                k === "del" && { backgroundColor: colors.orangeTint10 },
                pressed && { opacity: 0.7 },
              ]}>
              {k === "del" ? (
                <BackspaceIcon size={18} color={colors.brandOrange} />
              ) : (
                <Title>{k}</Title>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  card: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface2,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginBottom: 20,
  },
  display: {
    backgroundColor: colors.surface3,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  grid: {
    gap: 8,
    marginBottom: 16,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  key: {
    flex: 1,
    height: 54,
    borderRadius: 11,
    backgroundColor: colors.surface3,
    alignItems: "center",
    justifyContent: "center",
  },
});
