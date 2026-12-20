import "../global.css";

import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/src/components/common/ErrorBoundary";
import { LaunchOverlay } from "@/src/components/launch/LaunchOverlay";
import {
  persistOptions,
  queryClient,
  subscribeAppFocus,
} from "@/src/lib/queryClient";
import { useAuthStore } from "@/src/stores/auth.store";

SplashScreen.preventAutoHideAsync().catch(() => {});

const SHARED_ROUTES = new Set([
  "chat",
  "settings",
  "parent",
  "profile-settings",
  "security",
  "security-verify",
  "security-new-password",
  "training",
]);

// One registered family per weight — React Native can't reliably vary a single
// variable font, so Outfit (body) and Barlow Condensed (headings) each ship
// static per-weight files. See src/components/ui/Typography.tsx.
const FONTS = {
  "Outfit-Regular": require("../assets/fonts/Outfit-Regular.ttf"),
  "Outfit-Medium": require("../assets/fonts/Outfit-Medium.ttf"),
  "Outfit-SemiBold": require("../assets/fonts/Outfit-SemiBold.ttf"),
  "Outfit-Bold": require("../assets/fonts/Outfit-Bold.ttf"),
  "Outfit-ExtraBold": require("../assets/fonts/Outfit-ExtraBold.ttf"),
  "BarlowCondensed-SemiBold": require("../assets/fonts/BarlowCondensed-SemiBold.ttf"),
  "BarlowCondensed-Bold": require("../assets/fonts/BarlowCondensed-Bold.ttf"),
  "BarlowCondensed-ExtraBold": require("../assets/fonts/BarlowCondensed-ExtraBold.ttf"),
  "BarlowCondensed-Black": require("../assets/fonts/BarlowCondensed-Black.ttf"),
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONTS);

  const { status, primaryRole, session, hydrate } = useAuthStore();
  const router = useRouter();
  const segments = useSegments() as string[];

  // Hydrate auth state once on mount
  useEffect(() => {
    hydrate();
  }, []);

  // Stale queries refresh when the app returns to the foreground.
  useEffect(() => subscribeAppFocus(), []);

  // Route guard
  useEffect(() => {
    if (status === "loading") return;

    const inAuth = segments[0] === "(auth)";
    const inApp = segments[0] === "(app)";
    const inRoot = !inAuth && !inApp;
    const inVerify = inAuth && segments[1] === "verify-email";
    const inResetPassword = inAuth && segments[1] === "reset-password";

    if (status === "unauthenticated") {
      if (!inRoot && !inAuth) {
        router.replace("/");
      }
      return;
    }

    if (status === "needs_verification") {
      if (!inVerify) {
        router.replace("/(auth)/verify-email");
      }
      return;
    }

    if (status === "authenticated") {
      // Allow the reset-password screen to complete before redirecting.
      if (inResetPassword) return;

      // Fall back to session user_metadata when profile hasn't loaded yet.
      // This prevents defaulting to "player" while primaryRole is still null.
      const role =
        primaryRole ??
        (session?.user?.user_metadata?.role as
          | import("@/src/types/database.types").RoleType
          | undefined) ??
        null;

      // Don't redirect until we know the role — avoids landing on the wrong dashboard.
      if (!role) return;

      if (inRoot || inAuth) {
        router.replace(`/(app)/${role}` as `/(app)/${typeof role}`);
        return;
      }
      // Prevent a user from staying on another role's dashboard.
      // Shared screens (chat, settings) and parent-only nested routes are allowed.
      if (inApp && segments[1] !== role && !SHARED_ROUTES.has(segments[1])) {
        router.replace(`/(app)/${role}` as `/(app)/${typeof role}`);
      }
    }
  }, [status, segments, primaryRole, session]);

  const ready = (fontsLoaded || fontError) && status !== "loading";
  // The native splash stays up until the app is ready; LaunchOverlay then
  // takes its place and animates into wherever the launch lands.
  const launchTarget =
    status === "authenticated"
      ? "app"
      : status === "needs_verification"
        ? "auth"
        : "splash";

  // The query provider mounts straight away (not behind `ready`) so the
  // persisted cache is restoring from disk while fonts and auth load.
  return (
    <ErrorBoundary>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}>
        {ready ? (
          <KeyboardProvider>
            <SafeAreaProvider style={{ backgroundColor: "#1A1718" }}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: "fade",
                  contentStyle: { backgroundColor: "#1A1718" },
                }}
              />
              <LaunchOverlay target={launchTarget} />
            </SafeAreaProvider>
          </KeyboardProvider>
        ) : null}
      </PersistQueryClientProvider>
    </ErrorBoundary>
  );
}
