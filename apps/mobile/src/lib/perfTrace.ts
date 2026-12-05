// TEMPORARY — development-only timing for the "check-in → player" wait.
// Logs `[perf] <label> +<ms since trace start>` to the Metro console. Remove
// this file and its call sites once the slow step is found.

let start: number | null = null;

/** Starts (or restarts) the trace — call at the user's tap. */
export function perfStart(label: string): void {
  if (!__DEV__) return;
  start = performance.now();
  console.log(`[perf] ── ${label}`);
}

/** Logs a step relative to the trace start. Starts one if none is running,
 * so opening the player directly (resume) still gets timings. */
export function perfMark(label: string): void {
  if (!__DEV__) return;
  if (start === null) perfStart("(player opened)");
  console.log(
    `[perf] ${label.padEnd(36)} +${Math.round(performance.now() - start!)}ms`,
  );
}

/** Times one awaited step: logs when it settles, with its own duration. */
export async function perfStep<T>(label: string, work: Promise<T>): Promise<T> {
  if (!__DEV__) return work;
  const t = performance.now();
  try {
    return await work;
  } finally {
    perfMark(`${label} (${Math.round(performance.now() - t)}ms)`);
  }
}
