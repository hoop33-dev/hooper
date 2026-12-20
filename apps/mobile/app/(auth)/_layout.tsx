import { Stack } from "expo-router";
import { useEffect } from "react";

import { useLaunchStore } from "@/src/stores/launch.store";

export default function AuthLayout() {
  // On a cold launch, lets the launch screen know it can reveal.
  const markReady = useLaunchStore((s) => s.markReady);
  useEffect(() => markReady("auth"), [markReady]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        contentStyle: { backgroundColor: "#1A1718" },
      }}
    />
  );
}
