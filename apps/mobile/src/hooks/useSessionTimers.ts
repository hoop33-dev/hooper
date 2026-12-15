import {
  createSessionTimers,
  type SessionTimers,
  type SessionTimersState,
} from "@/src/lib/sessionTimers";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";

/** One stopwatch + countdown store for the life of the player screen. While
 * the app was in the background a countdown may have run out with its
 * timeout held back, so coming back to the foreground re-checks it. */
export function useSessionTimersStore(): SessionTimers {
  const [timers] = useState(() => createSessionTimers());
  useEffect(() => {
    timers.checkDone();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") timers.checkDone();
    });
    return () => {
      sub.remove();
      timers.dispose();
    };
  }, [timers]);
  return timers;
}

export function useSessionTimersState(
  timers: SessionTimers,
): SessionTimersState {
  return useSyncExternalStore(timers.subscribe, timers.getState);
}

/** The current time, refreshed every `intervalMs` while `active` — drives a
 * running timer's digits without re-rendering anything else. */
export function useNow(active: boolean, intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
