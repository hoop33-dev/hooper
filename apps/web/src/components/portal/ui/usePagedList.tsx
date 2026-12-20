"use client";

import { cn } from "@/src/lib/cn";
import { normalizeQuery, type Page } from "@/src/lib/pagination";
import { useReportNavPending } from "@hooper/shared/next";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefObject,
} from "react";
import { PaginationFooter } from "./Pagination";

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Drives a server-paged list page from the URL. The page, search and any
 * filters live in the query string (`?page=3&q=squat&status=draft`), so the
 * server component fetches exactly one page, and back/forward and shared
 * links restore it.
 *
 * - Typing updates the box straight away; 300ms after the last keystroke the
 *   search is committed and the list goes back to page 1.
 * - Changing a filter also goes back to page 1.
 * - Every navigation runs in a transition, so the current rows stay on
 *   screen (dimmed, with the toolbar's busy bar) until the next page lands.
 * - Params the hook doesn't touch (e.g. `create=1`) are kept.
 */
export function usePagedList({ page, q }: { page: number; q: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  useReportNavPending(isPending);

  const [search, setSearch] = useState(q);
  // The last search pushed to the URL. A server `q` that differs from it came
  // from somewhere else (back/forward, a link) and replaces the box's text;
  // one that matches is just our own commit landing, which must not clobber
  // anything typed since.
  const committedQ = useRef(q);
  useEffect(() => {
    if (q !== committedQ.current) {
      committedQ.current = q;
      setSearch(q);
    }
  }, [q]);

  function hrefWith(updates: Record<string, string | null>) {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  function navigate(
    updates: Record<string, string | null>,
    mode: "push" | "replace",
  ) {
    const href = hrefWith(updates);
    startTransition(() => {
      if (mode === "push") router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    });
  }

  useEffect(() => {
    const next = normalizeQuery(search);
    if (next === committedQ.current) return;
    const timer = setTimeout(() => {
      committedQ.current = next;
      navigate({ q: next || null, page: null }, "replace");
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // `navigate` is recreated each render but only reads refs/URL state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  // A new page starts at the top of the list.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page]);

  return {
    /** The search box's live text (uncommitted while debouncing). */
    search,
    setSearch,
    setPage: (n: number) =>
      navigate({ page: n > 1 ? String(n) : null }, "push"),
    /** Starts loading a page (rows included) before it's clicked: the pager
     * calls this when the pointer or focus reaches one of its buttons. A
     * plain prefetch of a dynamic page only fetches its loading skeleton, so
     * this asks for the full render; the router reuses it on the click. */
    prefetchPage: (n: number) =>
      router.prefetch(hrefWith({ page: n > 1 ? String(n) : null }), {
        kind: PrefetchKind.FULL,
      }),
    /** Sets a filter param ("" clears it) and goes back to page 1. */
    setFilter: (key: string, value: string) =>
      navigate({ [key]: value || null, page: null }, "push"),
    isPending,
    listRef,
  };
}

/** The scrolling area of a paged list: dims and stops taking clicks while
 * the next page loads. */
export function PagedListBody({
  listRef,
  busy,
  className,
  children,
}: {
  listRef: RefObject<HTMLDivElement | null>;
  busy: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      ref={listRef}
      aria-busy={busy}
      className={cn(
        "flex-1 overflow-y-auto transition-opacity duration-150 motion-reduce:transition-none",
        busy && "pointer-events-none opacity-50",
        className,
      )}>
      {children}
    </div>
  );
}

/**
 * A paged list's scrolling body plus its pagination footer. `shownCount` is
 * how many rows are on screen now — it differs from `page.rows.length` while
 * an optimistic delete is in flight, and the total follows it.
 */
export function PagedListArea({
  list,
  page,
  shownCount = page.rows.length,
  noun,
  q,
  className = "px-7 py-2",
  children,
}: {
  list: Pick<
    ReturnType<typeof usePagedList>,
    "listRef" | "isPending" | "setPage" | "prefetchPage"
  >;
  page: Page<unknown>;
  shownCount?: number;
  noun: string;
  q: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <PagedListBody
        listRef={list.listRef}
        busy={list.isPending}
        className={className}>
        {children}
      </PagedListBody>
      <PaginationFooter
        page={page.page}
        total={page.total + shownCount - page.rows.length}
        pageSize={page.pageSize}
        noun={noun}
        q={q}
        busy={list.isPending}
        onPage={list.setPage}
        onIntent={list.prefetchPage}
      />
    </>
  );
}
