"use client";

import { normalizeQuery, type Page } from "@/src/lib/pagination";
import type { ExerciseOption } from "@/src/services/exercise.service";
import type {
  ExerciseWithDetails,
  LibrarySequenceWithDetails,
  SessionTemplateSummary,
} from "@hooper/db";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

/**
 * Client-side cache for the editors' paged library pickers (program tray,
 * session / block side panel, the block "+ Add" popover).
 *
 * Pages come from `/api/library/<kind>` as the coach pages, searches or
 * filters. Every row a page brings in is also remembered by id, so the
 * editor's lookups (`exercisesById`, template / sequence maps used by the
 * drop handlers and the measurement modal's variant options) always know
 * whatever the coach could have dragged — without the whole library being
 * loaded up front.
 *
 * Module-scoped: it lives for the browser tab, shared by every picker.
 * Pages expire after a minute, and `invalidateLibrary()` drops a kind's
 * pages straight away (e.g. after creating an exercise from the tray).
 */

export type LibraryKind = "exercises" | "blocks" | "sequences";

type RowOf = {
  exercises: ExerciseWithDetails;
  blocks: SessionTemplateSummary;
  sequences: LibrarySequenceWithDetails;
};

export type LibraryQuery = {
  q: string;
  page: number;
  size: number;
  /** Exercises: a category id (its subcategories are included). */
  category?: string;
  /** Blocks: a template id to leave out (the one being edited). */
  exclude?: string;
};

const PAGE_TTL_MS = 60_000;

type PageEntry = {
  at: number;
  promise: Promise<Page<unknown>>;
  /** Set once the page has arrived, so a picker can show it on its very
   * first render instead of flashing a loading state. */
  value?: Page<unknown>;
};
const pageCache = new Map<string, PageEntry>();
const known: { [K in LibraryKind]: Map<string, RowOf[K]> } = {
  exercises: new Map(),
  blocks: new Map(),
  sequences: new Map(),
};
const generation: Record<LibraryKind, number> = {
  exercises: 0,
  blocks: 0,
  sequences: 0,
};
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function pageKey(kind: LibraryKind, query: LibraryQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    size: String(query.size),
  });
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.exclude) params.set("exclude", query.exclude);
  return `${kind}?${params}`;
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin" });
  const body = (await readJson(res)) as (T & { error?: string }) | null;
  if (!res.ok || !body) {
    throw new Error(body?.error ?? "Couldn't load the library.");
  }
  return body;
}

function remember<K extends LibraryKind>(kind: K, rows: RowOf[K][]) {
  const map = known[kind] as Map<string, RowOf[K]>;
  for (const row of rows) {
    map.set(row.id, row);
    if (kind === "exercises") {
      for (const variant of (row as ExerciseWithDetails).variants) {
        (map as Map<string, ExerciseWithDetails>).set(variant.id, variant);
      }
    }
  }
}

/** One page, from the cache when it's fresh. */
export function loadLibraryPage<K extends LibraryKind>(
  kind: K,
  query: LibraryQuery,
): Promise<Page<RowOf[K]>> {
  const key = pageKey(kind, query);
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.at < PAGE_TTL_MS) {
    return hit.promise as Promise<Page<RowOf[K]>>;
  }
  const entry: PageEntry = {
    at: Date.now(),
    promise: fetchPageOnce(kind, key),
  };
  pageCache.set(key, entry);
  return entry.promise as Promise<Page<RowOf[K]>>;
}

/** The page if it's already here and fresh, without fetching. */
export function peekLibraryPage<K extends LibraryKind>(
  kind: K,
  query: LibraryQuery,
): Page<RowOf[K]> | null {
  const hit = pageCache.get(pageKey(kind, query));
  if (!hit?.value || Date.now() - hit.at >= PAGE_TTL_MS) return null;
  return hit.value as Page<RowOf[K]>;
}

/** Seeds the cache with a page the server already rendered (the editors'
 * first library page), so the picker shows it without a request. Safe to
 * call during render: it doesn't notify subscribers. */
export function primeLibraryPage<K extends LibraryKind>(
  kind: K,
  query: LibraryQuery,
  page: Page<RowOf[K]>,
): void {
  const key = pageKey(kind, query);
  if (pageCache.get(key)?.value) return;
  remember(kind, page.rows);
  pageCache.set(key, {
    at: Date.now(),
    promise: Promise.resolve(page as Page<unknown>),
    value: page as Page<unknown>,
  });
}

/** Warms the page after this one, so "next" is instant. */
function prefetchNext<K extends LibraryKind>(
  kind: K,
  query: LibraryQuery,
  page: Page<RowOf[K]>,
): void {
  if (page.page * page.pageSize >= page.total) return;
  const next = { ...query, page: page.page + 1 };
  if (pageCache.has(pageKey(kind, next))) return;
  void (async () => {
    try {
      await loadLibraryPage(kind, next);
    } catch {
      // A failed prefetch just means "next" fetches normally.
    }
  })();
}

async function fetchPageOnce<K extends LibraryKind>(
  kind: K,
  key: string,
): Promise<Page<RowOf[K]>> {
  try {
    const page = await getJson<Page<RowOf[K]>>(`/api/library/${key}`);
    remember(kind, page.rows);
    const entry = pageCache.get(key);
    if (entry) entry.value = page as Page<unknown>;
    emit();
    return page;
  } catch (e) {
    // A failed page shouldn't stick: the next attempt refetches.
    pageCache.delete(key);
    throw e;
  }
}

let exerciseOptions: Promise<ExerciseOption[]> | null = null;
let fullExerciseLibrary: Promise<ExerciseWithDetails[]> | null = null;

/** Every base exercise's id + name — the create modal's "variant of" list. */
export function loadExerciseOptions(): Promise<ExerciseOption[]> {
  exerciseOptions ??= (async () => {
    try {
      return await getJson<ExerciseOption[]>("/api/library/exercise-options");
    } catch (e) {
      exerciseOptions = null;
      throw e;
    }
  })();
  return exerciseOptions;
}

/** The whole exercise library, loaded only when a placed sequence is
 * opened for editing (its step picker browses everything). */
export function loadFullExerciseLibrary(): Promise<ExerciseWithDetails[]> {
  fullExerciseLibrary ??= (async () => {
    try {
      const rows = await getJson<ExerciseWithDetails[]>(
        "/api/library/exercises-all",
      );
      remember("exercises", rows);
      emit();
      return rows;
    } catch (e) {
      fullExerciseLibrary = null;
      throw e;
    }
  })();
  return fullExerciseLibrary;
}

/** Drops a kind's cached pages so open pickers refetch — after creating an
 * exercise or saving a block as a template. */
export function invalidateLibrary(kind: LibraryKind): void {
  for (const key of [...pageCache.keys()]) {
    if (key.startsWith(`${kind}?`)) pageCache.delete(key);
  }
  if (kind === "exercises") {
    exerciseOptions = null;
    fullExerciseLibrary = null;
  }
  generation[kind]++;
  emit();
}

/** `seed` (server-loaded rows) plus every row of this kind a picker has
 * loaded since, by id. Server rows win when both have one. */
export function useKnownLibraryRows<K extends LibraryKind>(
  kind: K,
  seed: RowOf[K][],
): RowOf[K][] {
  const v = useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );
  return useMemo(() => {
    const ids = new Set(seed.map((row) => row.id));
    const extra = [...(known[kind] as Map<string, RowOf[K]>).values()].filter(
      (row) => !ids.has(row.id),
    );
    return extra.length ? [...seed, ...extra] : seed;
    // `v` is the store version: recompute when a page brings in new rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, seed, v]);
}

export type LibraryPageState<T> = {
  /** The last page that loaded — kept on screen while the next one loads. */
  data: Page<T> | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
};

/** Loads one page of a library kind while `enabled`. */
export function useLibraryPage<K extends LibraryKind>(
  kind: K,
  query: LibraryQuery,
  enabled = true,
): LibraryPageState<RowOf[K]> {
  const [data, setData] = useState<Page<RowOf[K]> | null>(() =>
    peekLibraryPage(kind, query),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const gen = useSyncExternalStore(
    subscribe,
    () => generation[kind],
    () => 0,
  );
  const key = pageKey(kind, query);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setError(null);
    const cached = peekLibraryPage(kind, query);
    if (cached) {
      // Already here (seeded by the server, prefetched, or seen before):
      // show it straight away and just warm the next page.
      setData(cached);
      setLoading(false);
      prefetchNext(kind, query, cached);
      return;
    }
    setLoading(true);
    void (async () => {
      try {
        const page = await loadLibraryPage(kind, query);
        if (cancelled) return;
        setData(page);
        prefetchNext(kind, query, page);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Couldn't load the library.");
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // `key` encodes `query`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, key, enabled, gen, nonce]);

  return { data, loading, error, retry: () => setNonce((n) => n + 1) };
}

const SEARCH_DEBOUNCE_MS = 300;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export type LibraryPicker<T> = LibraryPageState<T> & {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
  /** The committed (debounced) search the rows match. */
  q: string;
  /** Loading, or still waiting out the search debounce. */
  busy: boolean;
  setPage: (page: number) => void;
};

/**
 * A paged picker over one library kind: debounces `search`, and goes back
 * to page 1 whenever the search, category or exclusion changes.
 */
export function useLibraryPicker<K extends LibraryKind>(
  kind: K,
  {
    search,
    category,
    exclude,
    size,
    enabled = true,
  }: {
    search: string;
    category?: string;
    exclude?: string;
    size: number;
    enabled?: boolean;
  },
): LibraryPicker<RowOf[K]> {
  const q = useDebounced(normalizeQuery(search), SEARCH_DEBOUNCE_MS);
  // The page belongs to one search: a new search (or filter) reads as page 1
  // on the very render it lands, so no request goes out for the old page.
  const filterKey = `${q}\u0000${category ?? ""}\u0000${exclude ?? ""}`;
  const [paged, setPaged] = useState({ filterKey, page: 1 });
  const page = paged.filterKey === filterKey ? paged.page : 1;

  const state = useLibraryPage(
    kind,
    { q, page, size, category: category || undefined, exclude },
    enabled,
  );
  const rows = state.data?.rows ?? [];
  return {
    ...state,
    rows,
    page,
    pageSize: size,
    total: state.data?.total ?? 0,
    q,
    busy: state.loading || normalizeQuery(search) !== q,
    setPage: (next: number) => setPaged({ filterKey, page: next }),
  };
}
