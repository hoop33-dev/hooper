import type { Result } from "./result";
import { err, ok } from "./result";

/** Rows per page on every portal list page and the editors' side panel. */
export const PAGE_SIZE = 25;
/** The program editor's bottom tray shows a fixed 7 × 2 card grid. */
export const TRAY_PAGE_SIZE = 14;
/** Upper bound a caller (e.g. the library route handlers) may ask for. */
export const MAX_PAGE_SIZE = 100;
/** Search text beyond this is ignored — nobody types a 100-char exercise. */
const MAX_QUERY_LENGTH = 100;

/** One page of a server-paged list. `total` counts every matching row across
 * all pages. */
export type Page<T> = {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a search param, or "" when absent. */
export function firstParam(sp: SearchParams, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Parses a 1-based page number; anything missing or invalid is page 1. */
export function parsePage(raw: string | null | undefined): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function normalizeQuery(raw: string | null | undefined): string {
  return (raw ?? "").trim().slice(0, MAX_QUERY_LENGTH);
}

export type ListParams = { page: number; q: string };

/** `?page=3&q=squat` → `{ page: 3, q: "squat" }`. */
export function parseListParams(sp: SearchParams): ListParams {
  return {
    page: parsePage(firstParam(sp, "page")),
    q: normalizeQuery(firstParam(sp, "q")),
  };
}

/** Inclusive `[from, to]` row range for PostgREST's `.range()`. */
export function pageRange(page: number, pageSize: number): [number, number] {
  const from = (Math.max(1, page) - 1) * pageSize;
  return [from, from + pageSize - 1];
}

/** The last page number — 1 for an empty list, so "Page 1 of 1". */
export function lastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Escapes LIKE/ILIKE metacharacters so user text matches literally. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * A PostgREST `.or()` filter matching `term` as a case-insensitive substring
 * of any of `columns`. The pattern is double-quoted so commas, parentheses
 * and dots in the search text can't break out of the filter syntax; inside
 * the quotes PostgREST unescapes `\\` and `\"`.
 */
export function ilikeAnyFilter(columns: string[], term: string): string {
  const pattern = `%${escapeLike(term)}%`;
  const quoted = `"${pattern.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
  return columns.map((col) => `${col}.ilike.${quoted}`).join(",");
}

/** Search text split into words, for "every word matches some column". */
export function searchWords(q: string): string[] {
  return q.split(/\s+/).filter(Boolean);
}

type PagedResponse<Row> = {
  data: Row[] | null;
  error: { message: string; code?: string } | null;
  count: number | null;
};

/** A PostgREST select (with `{ count: "exact" }`) that can still be ranged. */
export interface RangeableQuery<Row> {
  range(from: number, to: number): PromiseLike<PagedResponse<Row>>;
}

/**
 * Runs `build()` for one page. `build` must return a fresh query each call,
 * selected with `{ count: "exact" }`, filtered and ordered (with a unique
 * tie-breaker such as `id`, so offset pages stay stable).
 *
 * Asking for a page past the end makes PostgREST answer 416 / PGRST103
 * without the rows — e.g. after deleting the only row on the last page. That
 * comes back as an empty page carrying the real total (from a one-row
 * re-query), so the caller can redirect to the new last page.
 */
export async function fetchPage<Row>(
  build: () => RangeableQuery<Row>,
  page: number,
  pageSize: number,
): Promise<Result<Page<Row>>> {
  const [from, to] = pageRange(page, pageSize);
  const { data, error, count } = await build().range(from, to);
  if (error) {
    if (error.code !== "PGRST103") return err(error.message);
    const probe = await build().range(0, 0);
    if (probe.error) return err(probe.error.message);
    return ok({ rows: [], total: probe.count ?? 0, page, pageSize });
  }
  return ok({ rows: data ?? [], total: count ?? 0, page, pageSize });
}

/** Swaps a page's rows for derived ones, keeping the paging fields. */
export function mapPage<A, B>(page: Page<A>, rows: B[]): Page<B> {
  return { ...page, rows };
}

export function emptyPage<T>(page: number, pageSize: number): Page<T> {
  return { rows: [], total: 0, page, pageSize };
}

function toUrlSearchParams(
  sp: SearchParams | URLSearchParams,
): URLSearchParams {
  if (sp instanceof URLSearchParams) return new URLSearchParams(sp);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) if (v !== undefined) params.append(key, v);
  }
  return params;
}

/**
 * The URL for `page` of the current list, keeping every other param
 * (search, filters, `create=1`). Page 1 drops the param entirely.
 */
export function hrefForPage(
  pathname: string,
  sp: SearchParams | URLSearchParams,
  page: number,
): string {
  const params = toUrlSearchParams(sp);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** Where to send a request for a page past the end, or null if it's fine. */
export function pastEndRedirect(
  pathname: string,
  sp: SearchParams,
  page: Page<unknown>,
): string | null {
  const last = lastPage(page.total, page.pageSize);
  return page.page > last ? hrefForPage(pathname, sp, last) : null;
}
