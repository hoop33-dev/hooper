/**
 * The session player's two timers — a stopwatch and a countdown — which run
 * independently, so an athlete can time a rest with the countdown while the
 * stopwatch keeps the whole drill going.
 *
 * Lives outside React (one store per player screen, read with
 * `useSyncExternalStore`) so a running timer re-renders only the pieces that
 * show it, not the whole session player. Times are wall-clock based
 * (`startedAt` + `base`), so a timer stays correct across the app being
 * backgrounded, when JS intervals stop firing.
 */

export type TimerTab = "stopwatch" | "countdown";

export type Lap = { n: number; split: number; total: number };

export type StopwatchState = {
  running: boolean;
  /** Time banked before the current run. */
  base: number;
  /** When the current run started (ms epoch); meaningful only while running. */
  startedAt: number;
  laps: Lap[];
};

export type CountdownState = {
  running: boolean;
  base: number;
  startedAt: number;
  durationMs: number;
  /** Reached zero and not yet reset / restarted / dismissed. */
  done: boolean;
};

export type SessionTimersState = {
  stopwatch: StopwatchState;
  countdown: CountdownState;
  /** The tab the full-screen timer last showed. */
  tab: TimerTab;
};

export const COUNTDOWN_PRESETS_S = [30, 60, 90, 120, 180] as const;
const DEFAULT_COUNTDOWN_MS = 60_000;

/** Elapsed time of a stopwatch or countdown run. */
export function elapsedMs(
  t: { running: boolean; base: number; startedAt: number },
  now: number,
): number {
  return t.base + (t.running ? Math.max(0, now - t.startedAt) : 0);
}

export function remainingMs(cd: CountdownState, now: number): number {
  if (cd.done) return 0;
  return Math.max(0, cd.durationMs - elapsedMs(cd, now));
}

export function isStopwatchActive(sw: StopwatchState): boolean {
  return sw.running || sw.base > 0;
}

/** Running, paused part-way, or finished: anything but sitting at its full
 * duration. */
export function isCountdownActive(cd: CountdownState): boolean {
  return cd.running || cd.base > 0 || cd.done;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Stopwatch: "1:07.4". */
export function formatStopwatch(ms: number): string {
  const s = Math.floor(ms / 1000);
  const tenth = Math.floor(ms / 100) % 10;
  return `${Math.floor(s / 60)}:${pad(s % 60)}.${tenth}`;
}

/** Stopwatch in the header button, without tenths: "1:07". */
function formatStopwatchShort(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** Countdown, rounding up so it reads 0:01 until it actually hits zero. */
export function formatCountdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export type ChipDisplay =
  | { kind: "idle" }
  | { kind: "done" }
  | {
      kind: "countdown";
      label: string;
      running: boolean;
      /** 1 = full, 0 = empty. */
      fraction: number;
    }
  | { kind: "stopwatch"; label: string; running: boolean };

/** What the header's Timer button shows once the full-screen timer is
 * closed. With both timers going the countdown wins — it's the one with a
 * deadline the athlete needs to see. */
export function chipDisplay(
  state: SessionTimersState,
  now: number,
): ChipDisplay {
  const { countdown: cd, stopwatch: sw } = state;
  if (cd.done) return { kind: "done" };
  if (isCountdownActive(cd)) {
    const rem = remainingMs(cd, now);
    return {
      kind: "countdown",
      label: formatCountdown(rem),
      running: cd.running,
      fraction: cd.durationMs > 0 ? rem / cd.durationMs : 0,
    };
  }
  if (isStopwatchActive(sw)) {
    return {
      kind: "stopwatch",
      label: formatStopwatchShort(elapsedMs(sw, now)),
      running: sw.running,
    };
  }
  return { kind: "idle" };
}

/** Microwave-style entry for a custom countdown: digits fill from the right,
 * so "1" → 0:01, "130" → 1:30. Seconds over 59 roll into minutes ("90" is
 * 1:30). At most four digits (99:99). */
export function keypadDigitsToMs(digits: string): number {
  const d = digits.padStart(4, "0").slice(-4);
  const mm = parseInt(d.slice(0, 2), 10);
  const ss = parseInt(d.slice(2), 10);
  return (mm * 60 + ss) * 1000;
}

/** The typed digits shown as "m:ss" (unnormalised, so "90" reads 0:90 while
 * typing — what was keyed — and sets 1:30). */
export function keypadDigitsLabel(digits: string): string {
  const d = digits.padStart(4, "0").slice(-4);
  return `${parseInt(d.slice(0, 2), 10)}:${d.slice(2)}`;
}

export function pressKeypadKey(digits: string, key: string): string {
  if (key === "del") return digits.slice(0, -1);
  return (digits + key).replace(/^0+/, "").slice(0, 4);
}

type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** One run of start / pause on a stopwatch or countdown: banks the elapsed
 * time on pause, stamps the start on resume. */
function toggleRun<T extends StopwatchState | CountdownState>(
  t: T,
  now: number,
): T {
  return t.running
    ? { ...t, running: false, base: elapsedMs(t, now) }
    : { ...t, running: true, startedAt: now };
}

function withLap(sw: StopwatchState, now: number): StopwatchState {
  if (!sw.running) return sw;
  const total = elapsedMs(sw, now);
  const prev = sw.laps.length ? sw.laps[sw.laps.length - 1].total : 0;
  return {
    ...sw,
    laps: [...sw.laps, { n: sw.laps.length + 1, split: total - prev, total }],
  };
}

function toggleCountdownState(cd: CountdownState, now: number): CountdownState {
  // A finished countdown's Start is a restart from its full time.
  if (cd.done)
    return { ...cd, running: true, base: 0, startedAt: now, done: false };
  return toggleRun(cd, now);
}

const IDLE_COUNTDOWN = { running: false, base: 0, startedAt: 0, done: false };

export type SessionTimers = ReturnType<typeof createSessionTimers>;

export function createSessionTimers(
  clock: Clock = systemClock,
  init?: Partial<SessionTimersState>,
) {
  let state: SessionTimersState = {
    stopwatch: { running: false, base: 0, startedAt: 0, laps: [] },
    countdown: { ...IDLE_COUNTDOWN, durationMs: DEFAULT_COUNTDOWN_MS },
    tab: "stopwatch",
    ...init,
  };
  const listeners = new Set<() => void>();
  let doneTimer: unknown = null;

  function set(next: SessionTimersState) {
    state = next;
    listeners.forEach((l) => l());
  }

  function setStopwatch(stopwatch: StopwatchState) {
    set({ ...state, stopwatch });
  }

  function setCountdown(countdown: CountdownState) {
    set({ ...state, countdown });
    scheduleDone();
  }

  /** Arms one timeout for the moment the countdown reaches zero. Re-armed on
   * every countdown change (pause, +15s, new duration…). */
  function scheduleDone() {
    if (doneTimer !== null) clock.clearTimeout(doneTimer);
    doneTimer = null;
    const cd = state.countdown;
    if (!cd.running) return;
    doneTimer = clock.setTimeout(
      checkDone,
      Math.max(0, remainingMs(cd, clock.now())),
    );
  }

  /** Flips the countdown to done once its time is up. Called from the armed
   * timeout, and safe to call any time (e.g. when the app returns to the
   * foreground and timeouts may have been held back). */
  function checkDone() {
    const cd = state.countdown;
    if (!cd.running) return;
    if (remainingMs(cd, clock.now()) > 0) {
      scheduleDone();
      return;
    }
    setCountdown({ ...cd, running: false, base: cd.durationMs, done: true });
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    checkDone,
    setTab(tab: TimerTab) {
      if (state.tab !== tab) set({ ...state, tab });
    },

    toggleStopwatch: () =>
      setStopwatch(toggleRun(state.stopwatch, clock.now())),
    resetStopwatch: () =>
      setStopwatch({ running: false, base: 0, startedAt: 0, laps: [] }),
    lap: () => setStopwatch(withLap(state.stopwatch, clock.now())),

    toggleCountdown: () =>
      setCountdown(toggleCountdownState(state.countdown, clock.now())),
    resetCountdown: () =>
      setCountdown({ ...state.countdown, ...IDLE_COUNTDOWN }),
    setCountdownDuration(ms: number) {
      if (ms > 0) setCountdown({ ...IDLE_COUNTDOWN, durationMs: ms });
    },
    /** +15s: extends the current countdown. On a finished one it leaves the
     * extra time ready to start. */
    addCountdownTime(ms: number) {
      const cd = state.countdown;
      setCountdown({ ...cd, durationMs: cd.durationMs + ms, done: false });
    },

    /** Disarms the pending "countdown done" timeout. `checkDone()` re-arms
     * it, so a dispose/re-mount (React StrictMode) loses nothing. */
    dispose() {
      if (doneTimer !== null) clock.clearTimeout(doneTimer);
      doneTimer = null;
    },
  };
}

/** Seconds of a session actually spent training: from its start to now (or
 * to when it was paused), less the time it has spent paused before. */
export function sessionActiveSeconds(
  completion: {
    started_at: string;
    paused_at: string | null;
    paused_duration_seconds: number;
  },
  now: number,
): number {
  const end = completion.paused_at
    ? new Date(completion.paused_at).getTime()
    : now;
  const total = (end - new Date(completion.started_at).getTime()) / 1000;
  return Math.max(0, Math.floor(total - completion.paused_duration_seconds));
}

/** "34:12", or "1:04:12" past an hour. */
export function formatSessionTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
