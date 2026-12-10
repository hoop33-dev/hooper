import { useEffect, useState } from "react";

/** For `ms` after `done` flips false → true (and `enabled`), a key for the
 * celebration that's playing; null the rest of the time. Lets a component
 * mount its one-shot animation (pass the key as the animated child's `key`)
 * only while it plays, instead of every row on screen holding animation
 * state it almost never uses. Mounting with `done` already true — a resumed
 * session — isn't a flip, so nothing plays. Unticking cancels it. */
export function useCelebration(
  done: boolean,
  enabled: boolean,
  ms: number,
): number | null {
  const [prevDone, setPrevDone] = useState(done);
  const [key, setKey] = useState<number | null>(null);
  const [lastKey, setLastKey] = useState(0);

  // Derived during render (React's "adjust state on prop change" pattern),
  // not in an effect, so the animated child mounts in the same commit as the
  // tick — an effect would show one frame of the resting state first.
  if (done !== prevDone) {
    setPrevDone(done);
    if (done && enabled) {
      setKey(lastKey + 1);
      setLastKey(lastKey + 1);
    } else {
      setKey(null);
    }
  }

  useEffect(() => {
    if (key === null) return;
    const timer = setTimeout(
      () => setKey((current) => (current === key ? null : current)),
      ms,
    );
    return () => clearTimeout(timer);
  }, [key, ms]);

  return key;
}
