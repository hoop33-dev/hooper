import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

/** Refetches when the screen regains focus (coming back from the player,
 * partway through or finished), so progress shown on it is current. Skips
 * the first focus — the query's own mount fetch covers that — and never
 * cancels a fetch already in flight. Cached data stays on screen throughout. */
export function useRefetchOnFocus(
  refetch: (options: { cancelRefetch: boolean }) => unknown,
  enabled = true,
): void {
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      if (enabled) void refetch({ cancelRefetch: false });
    }, [refetch, enabled]),
  );
}
