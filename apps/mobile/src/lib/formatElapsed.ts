function elapsedMinutes(startedAt: string): number {
  return Math.max(
    1,
    Math.round((Date.now() - new Date(startedAt).getTime()) / 60_000),
  );
}

/** "started x ago" phrasing for an in-progress session — one rounded unit
 * ("3 hours", "2 days"). */
export function formatElapsed(startedAt: string): string {
  const minutes = elapsedMinutes(startedAt);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"}`;
  const weeks = Math.round(days / 7);
  return `${weeks} week${weeks === 1 ? "" : "s"}`;
}

/** Compact variant for the home resume card — keeps minutes under a day
 * ("37 min", "1 h 37 min"), then falls back to whole days. */
export function formatElapsedShort(startedAt: string): string {
  const minutes = elapsedMinutes(startedAt);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }
  const days = Math.round(minutes / (24 * 60));
  return `${days} day${days === 1 ? "" : "s"}`;
}
