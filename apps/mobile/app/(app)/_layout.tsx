import { Stack } from "expo-router";
import { useEffect } from "react";

import { useLaunchStore } from "@/src/stores/launch.store";

// Drill-in screens use a quick cross-fade rather than a slide — the native
// push (iOS default ~350ms; `slide_from_right` falls back to it there) felt
// sluggish. `animationDuration` only applies on iOS; Android's native fade
// is fixed at 150ms by react-native-screens.
const PUSH_OPTIONS = {
  animation: "fade",
  animationDuration: 100,
} as const;

const PUSH_SCREENS = [
  "profile-settings",
  "security",
  "security-verify",
  "security-new-password",
  "parent/view-as-child",
  "training/program",
  "training/preview",
  "training/pre-form",
  "training/play",
  "training/complete",
];

export default function AppLayout() {
  // On a cold launch, lets the launch screen know it can reveal.
  const markReady = useLaunchStore((s) => s.markReady);
  useEffect(() => markReady("app"), [markReady]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#1A1718" },
        animation: "none",
      }}>
      {PUSH_SCREENS.map((name) => (
        <Stack.Screen key={name} name={name} options={PUSH_OPTIONS} />
      ))}
    </Stack>
  );
}
