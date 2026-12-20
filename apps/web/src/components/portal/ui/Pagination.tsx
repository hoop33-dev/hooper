"use client";

import { cn } from "@/src/lib/cn";
import { lastPage } from "@/src/lib/pagination";
import { useEffect, useState, type ReactNode } from "react";

/** Darker than portal-orange so a focus ring passes 3:1 on white. */
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9441A]";
/** Small grey text that passes 4.5:1 on white (portal-text2 doesn't at 13px). */
const MUTED = "text-[#5E585A]";

const fmt = (n: number) => n.toLocaleString("en-NZ");

/** Clamps typed page text to 1..last, falling back to the current page. */
export function commitPageInput(
  raw: string,
  page: number,
  last: number,
): number {
  const n = Number.parseInt(raw, 10);
  return Math.min(last, Math.max(1, Number.isFinite(n) ? n : page));
}

/** "Showing 51–75 of 1,284 athletes" / "… of 109 results for “squat”". With
 * `short`, the design's narrow form: "26–50 of 109 for “squat”". */
export function PageCount({
  page,
  pageSize,
  total,
  noun,
  q,
  short = false,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun?: string;
  q?: string;
  short?: boolean;
}) {
  if (total === 0) return <span>No results</span>;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const b = (t: string) => <b className="text-portal-text1 font-bold">{t}</b>;
  if (short) {
    return (
      <span>
        {b(`${fmt(from)}–${fmt(to)}`)} of {fmt(total)}
        {q ? <> for “{q}”</> : null}
      </span>
    );
  }
  return (
    <span>
      Showing {b(`${fmt(from)}–${fmt(to)}`)} of {b(fmt(total))}{" "}
      {q ? <>results for “{q}”</> : noun}
    </span>
  );
}

const CHEVRONS = {
  first: "M12 6l-6 6 6 6M19 6l-6 6 6 6",
  prev: "M15 6l-6 6 6 6",
  next: "M9 6l6 6-6 6",
  last: "M12 6l6 6-6 6M5 6l6 6-6 6",
} as const;

function PagerButton({
  label,
  icon,
  disabled,
  onClick,
  onIntent,
  compact,
}: {
  label: string;
  icon: keyof typeof CHEVRONS;
  disabled: boolean;
  onClick: () => void;
  /** The pointer or focus reached the button: a chance to start loading. */
  onIntent?: () => void;
  compact: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={disabled ? undefined : onIntent}
      onFocus={disabled ? undefined : onIntent}
      className={cn(
        "border-portal-border bg-portal-card text-portal-text1 flex flex-shrink-0 items-center justify-center rounded-lg border transition-colors",
        compact ? "h-[30px] w-[30px]" : "h-[34px] w-[34px]",
        disabled ? "cursor-default opacity-40" : "hover:bg-[#F5F2EF]",
        FOCUS,
      )}>
      <svg
        aria-hidden="true"
        width={compact ? 15 : 16}
        height={compact ? 15 : 16}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round">
        <path d={CHEVRONS[icon]} />
      </svg>
    </button>
  );
}

/**
 * « ‹ Page [n] of N › » — pager B from the Pagination design. Type a page
 * and press Enter (or leave the box) to jump; the value is clamped to 1..N.
 */
export function PageJump({
  page,
  total,
  pageSize,
  busy = false,
  onPage,
  onIntent,
  compact = false,
  label = "Pagination",
}: {
  page: number;
  total: number;
  pageSize: number;
  busy?: boolean;
  onPage: (page: number) => void;
  /** Called with the page a button would go to, when the pointer or focus
   * reaches it — lets the caller prefetch that page ahead of the click. */
  onIntent?: (page: number) => void;
  compact?: boolean;
  label?: string;
}) {
  const last = lastPage(total, pageSize);
  const [value, setValue] = useState(String(page));
  useEffect(() => setValue(String(page)), [page]);

  function commit() {
    const n = commitPageInput(value, page, last);
    setValue(String(n));
    if (n !== page) onPage(n);
  }

  return (
    <nav
      aria-label={label}
      className={cn("flex items-center", compact ? "gap-1" : "gap-1.5")}>
      <PagerButton
        label="First page"
        icon="first"
        disabled={page <= 1 || busy}
        onClick={() => onPage(1)}
        onIntent={onIntent && (() => onIntent(1))}
        compact={compact}
      />
      <PagerButton
        label="Previous page"
        icon="prev"
        disabled={page <= 1 || busy}
        onClick={() => onPage(page - 1)}
        onIntent={onIntent && (() => onIntent(page - 1))}
        compact={compact}
      />
      <label
        className={cn(
          "text-portal-text1 flex items-center font-medium whitespace-nowrap",
          compact ? "mx-1.5 gap-1.5 text-[12.5px]" : "mx-1.5 gap-2 text-[13px]",
        )}>
        Page
        <input
          value={value}
          inputMode="numeric"
          aria-label={`Page number, 1 to ${last}`}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commit();
              e.currentTarget.blur();
            }
          }}
          className={cn(
            "border-portal-border-mid text-portal-text1 rounded-lg border bg-white text-center font-bold tabular-nums outline-none",
            compact
              ? "h-[30px] w-[42px] text-[12.5px]"
              : "h-[34px] w-[52px] text-[13px]",
            FOCUS,
          )}
        />
        <span className={cn(MUTED, "tabular-nums")}>of {fmt(last)}</span>
      </label>
      <PagerButton
        label="Next page"
        icon="next"
        disabled={page >= last || busy}
        onClick={() => onPage(page + 1)}
        onIntent={onIntent && (() => onIntent(page + 1))}
        compact={compact}
      />
      <PagerButton
        label="Last page"
        icon="last"
        disabled={page >= last || busy}
        onClick={() => onPage(last)}
        onIntent={onIntent && (() => onIntent(last))}
        compact={compact}
      />
    </nav>
  );
}

/** The list pages' footer: count on the left, page jump on the right. The
 * page controls only appear when there's more than one page. */
export function PaginationFooter({
  page,
  total,
  pageSize,
  noun,
  q,
  busy,
  onPage,
  onIntent,
  children,
}: {
  page: number;
  total: number;
  pageSize: number;
  noun: string;
  q?: string;
  busy?: boolean;
  onPage: (page: number) => void;
  onIntent?: (page: number) => void;
  /** Extra content between the count and the pager. */
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "border-portal-border bg-portal-card flex h-[60px] flex-shrink-0 items-center gap-4 border-t px-7 text-[13px] tabular-nums",
        MUTED,
      )}>
      <div className="min-w-0 flex-1 truncate">
        <PageCount
          page={page}
          pageSize={pageSize}
          total={total}
          noun={noun}
          q={q}
        />
      </div>
      {children}
      {lastPage(total, pageSize) > 1 && (
        <PageJump
          page={page}
          total={total}
          pageSize={pageSize}
          busy={busy}
          onPage={onPage}
          onIntent={onIntent}
        />
      )}
    </div>
  );
}

/** Loading placeholder matching `PaginationFooter`. */
export function PaginationFooterSkeleton() {
  return (
    <div className="border-portal-border bg-portal-card flex h-[60px] flex-shrink-0 items-center gap-4 border-t px-7">
      <div className="bg-portal-border/50 h-4 w-48 animate-pulse rounded" />
      <div className="bg-portal-border/50 ml-auto h-[34px] w-64 animate-pulse rounded-lg" />
    </div>
  );
}
