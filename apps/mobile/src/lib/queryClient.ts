import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { focusManager, QueryClient, type Query } from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The app-wide query cache. A module singleton (not created in a component)
 * so non-React code — the auth store kicking off the home-screen prefetch
 * at sign-in, the session player reusing a cached session tree — can reach
 * it too. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Screens render cached data straight away and refresh behind it; this
      // only stops back-to-back remounts from refetching the same thing.
      staleTime: 30_000,
      // Long enough for persisted entries to survive to the next app open.
      gcTime: DAY_MS,
      retry: 1,
    },
  },
});

/** Only queries that opt in with `meta: { persist: true }` are written to
 * disk — the small, high-value ones that make a cold start render instantly
 * (home cards, program session lists), not every session tree visited. */
function shouldPersist(query: Query): boolean {
  return query.state.status === "success" && query.meta?.persist === true;
}

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "hooper-query-cache",
  throttleTime: 1000,
});

export const persistOptions = {
  persister: queryPersister,
  maxAge: DAY_MS,
  // Bump when a persisted query's data shape changes, so an old cache isn't
  // read back into new code.
  buster: "1",
  dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
};

/** Treats the app coming to the foreground as a window focus, so stale
 * queries refresh when the athlete returns to the app. Returns the
 * unsubscribe. */
export function subscribeAppFocus(): () => void {
  const sub = AppState.addEventListener("change", (status: AppStateStatus) => {
    focusManager.setFocused(status === "active");
  });
  return () => sub.remove();
}

/** Drops every cached query, in memory and on disk — on sign-out, so the next
 * account never sees the previous one's programs. */
export async function clearQueryCache(): Promise<void> {
  queryClient.clear();
  try {
    await queryPersister.removeClient();
  } catch {
    // Nothing persisted, or storage unavailable — the in-memory clear is
    // what matters for this session.
  }
}
