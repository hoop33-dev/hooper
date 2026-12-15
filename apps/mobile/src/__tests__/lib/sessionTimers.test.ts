import {
  chipDisplay,
  createSessionTimers,
  formatCountdown,
  formatSessionTime,
  formatStopwatch,
  keypadDigitsLabel,
  keypadDigitsToMs,
  pressKeypadKey,
  sessionActiveSeconds,
} from "@/src/lib/sessionTimers";

/** A hand-wound clock: `advance` moves time and fires due timeouts. */
function fakeClock() {
  let now = 1_000_000;
  let pending: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 1;
  return {
    now: () => now,
    setTimeout: (fn: () => void, ms: number) => {
      const id = nextId++;
      pending.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimeout: (id: unknown) => {
      pending = pending.filter((p) => p.id !== id);
    },
    advance(ms: number) {
      now += ms;
      const due = pending.filter((p) => p.at <= now);
      pending = pending.filter((p) => p.at > now);
      due.forEach((p) => p.fn());
    },
  };
}

describe("formatting", () => {
  it("formats stopwatch and countdown times", () => {
    expect(formatStopwatch(67_400)).toBe("1:07.4");
    expect(formatCountdown(59_001)).toBe("1:00");
    expect(formatCountdown(500)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
  });
});

describe("custom countdown keypad", () => {
  it("fills digits from the right, microwave style", () => {
    let d = "";
    for (const k of ["1", "3", "0"]) d = pressKeypadKey(d, k);
    expect(keypadDigitsLabel(d)).toBe("1:30");
    expect(keypadDigitsToMs(d)).toBe(90_000);
  });

  it("rolls seconds over 59 into minutes", () => {
    expect(keypadDigitsToMs("90")).toBe(90_000);
  });

  it("ignores leading zeros, caps at four digits, deletes", () => {
    expect(pressKeypadKey("", "00")).toBe("");
    expect(pressKeypadKey("1234", "5")).toBe("1234");
    expect(pressKeypadKey("12", "del")).toBe("1");
  });
});

describe("session timers", () => {
  it("runs the stopwatch and records laps", () => {
    const clock = fakeClock();
    const t = createSessionTimers(clock);
    t.toggleStopwatch();
    clock.advance(20_000);
    t.lap();
    clock.advance(15_000);
    t.lap();
    expect(t.getState().stopwatch.laps.map((l) => l.split)).toEqual([
      20_000, 15_000,
    ]);
    t.toggleStopwatch();
    clock.advance(10_000);
    expect(chipDisplay(t.getState(), clock.now())).toEqual({
      kind: "stopwatch",
      label: "0:35",
      running: false,
    });
  });

  it("finishes a countdown and can restart it", () => {
    const clock = fakeClock();
    const t = createSessionTimers(clock);
    t.setCountdownDuration(5_000);
    t.toggleCountdown();
    clock.advance(4_999);
    expect(t.getState().countdown.done).toBe(false);
    clock.advance(1);
    expect(t.getState().countdown).toMatchObject({
      done: true,
      running: false,
    });
    expect(chipDisplay(t.getState(), clock.now()).kind).toBe("done");
    t.toggleCountdown();
    expect(t.getState().countdown).toMatchObject({
      done: false,
      running: true,
      base: 0,
    });
  });

  it("re-arms the finish when time is added or paused", () => {
    const clock = fakeClock();
    const t = createSessionTimers(clock);
    t.setCountdownDuration(10_000);
    t.toggleCountdown();
    clock.advance(8_000);
    t.addCountdownTime(15_000);
    clock.advance(5_000);
    expect(t.getState().countdown.done).toBe(false);
    t.toggleCountdown(); // paused at 13s of 25s
    clock.advance(60_000);
    expect(t.getState().countdown.done).toBe(false);
    t.toggleCountdown();
    clock.advance(11_999);
    expect(t.getState().countdown.done).toBe(false);
    clock.advance(1);
    expect(t.getState().countdown.done).toBe(true);
  });

  it("runs both at once, the button showing the countdown", () => {
    const clock = fakeClock();
    const t = createSessionTimers(clock);
    t.toggleStopwatch();
    t.setCountdownDuration(30_000);
    t.toggleCountdown();
    clock.advance(10_000);
    expect(chipDisplay(t.getState(), clock.now())).toMatchObject({
      kind: "countdown",
      label: "0:20",
    });
    // Once the countdown is reset the stopwatch shows through, still going.
    t.resetCountdown();
    expect(chipDisplay(t.getState(), clock.now())).toEqual({
      kind: "stopwatch",
      label: "0:10",
      running: true,
    });
  });

  it("catches a countdown that ran out while its timeout was held back", () => {
    const clock = fakeClock();
    const t = createSessionTimers(clock);
    t.setCountdownDuration(5_000);
    t.toggleCountdown();
    t.dispose();
    clock.advance(9_000);
    expect(t.getState().countdown.done).toBe(false);
    t.checkDone();
    expect(t.getState().countdown.done).toBe(true);
  });
});

describe("session time so far", () => {
  it("counts to the pause, less earlier pauses", () => {
    const started = Date.parse("2026-12-15T10:00:00Z");
    expect(
      sessionActiveSeconds(
        {
          started_at: new Date(started).toISOString(),
          paused_at: new Date(started + 40 * 60_000).toISOString(),
          paused_duration_seconds: 5 * 60 + 48,
        },
        started + 99 * 60_000,
      ),
    ).toBe(34 * 60 + 12);
  });

  it("formats minutes, and hours past an hour", () => {
    expect(formatSessionTime(34 * 60 + 12)).toBe("34:12");
    expect(formatSessionTime(3600 + 4 * 60 + 12)).toBe("1:04:12");
  });
});
