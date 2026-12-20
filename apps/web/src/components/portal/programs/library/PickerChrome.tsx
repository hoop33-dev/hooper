"use client";

import { lastPage } from "@/src/lib/pagination";
import { AppLink } from "@hooper/shared/next";
import type { ReactNode } from "react";
import { PageCount, PageJump } from "../../ui/Pagination";
import type { LibraryPicker } from "./libraryStore";

/** "26–50 of 109 for “squat”", "Loading…" before the first page, or
 * "No results". */
export function PickerCount({ picker }: { picker: LibraryPicker<unknown> }) {
  if (!picker.data) return <span>{picker.error ? "" : "Loading…"}</span>;
  return (
    <PageCount
      page={picker.data.page}
      pageSize={picker.pageSize}
      total={picker.total}
      q={picker.q}
      short
    />
  );
}

/** The compact « ‹ Page [n] of N › », shown only with more than one page. */
export function PickerPageJump({
  picker,
  onPage,
}: {
  picker: LibraryPicker<unknown>;
  onPage: (page: number) => void;
}) {
  if (!picker.data || lastPage(picker.total, picker.pageSize) <= 1) return null;
  return (
    <PageJump
      page={picker.page}
      total={picker.total}
      pageSize={picker.pageSize}
      busy={picker.loading}
      onPage={onPage}
      compact
      label="Library pages"
    />
  );
}

/** The side panel's footer: pager on one row, then the count and the
 * library link (the Pagination design's block-editor panel). */
export function PickerPanelFooter({
  picker,
  onPage,
  manageHref,
  hint,
}: {
  picker: LibraryPicker<unknown>;
  onPage: (page: number) => void;
  manageHref: string;
  hint?: ReactNode;
}) {
  return (
    <div className="border-portal-border flex flex-col gap-2.5 border-t px-3 pt-2.5 pb-3">
      <div className="flex justify-center empty:hidden">
        <PickerPageJump picker={picker} onPage={onPage} />
      </div>
      {hint && (
        <p className="text-portal-text3 px-1 text-[10px] leading-relaxed">
          {hint}
        </p>
      )}
      <div className="flex items-center justify-between gap-2 px-1 text-xs text-[#5E585A] tabular-nums">
        <span className="min-w-0 truncate">
          <PickerCount picker={picker} />
        </span>
        <AppLink
          href={manageHref}
          className="flex-shrink-0 font-semibold text-[#C9441A] hover:underline">
          Manage library →
        </AppLink>
      </div>
    </div>
  );
}

/** Error with Retry, or the empty message, for a picker's list area. Null
 * when there are rows to show. */
export function PickerStatus({
  picker,
  empty,
  onClearSearch,
}: {
  picker: LibraryPicker<unknown>;
  empty: string;
  onClearSearch?: () => void;
}) {
  if (picker.error && !picker.loading) {
    return (
      <div className="text-portal-text1 flex flex-col items-center gap-2 px-3.5 py-6 text-center text-xs">
        Something went wrong. Try again.
        <button
          type="button"
          onClick={picker.retry}
          className="border-portal-border bg-portal-card hover:bg-portal-bg rounded-lg border px-3 py-1 font-semibold">
          Retry
        </button>
      </div>
    );
  }
  if (!picker.data || picker.rows.length > 0) return null;
  if (picker.q) {
    return (
      <div className="px-3.5 py-6 text-center text-xs text-[#5E585A]">
        No matches for “{picker.q}”.
        {onClearSearch && (
          <div className="mt-2">
            <button
              type="button"
              onClick={onClearSearch}
              className="text-portal-orange font-semibold hover:underline">
              Clear search
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="text-portal-text3 px-3.5 py-6 text-center text-xs">
      {empty}
    </div>
  );
}

/** Placeholder rows for the very first load of a picker. */
export function PickerSkeletonRows({ count = 8 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="border-portal-border flex items-center gap-2 border-b px-3.5 py-2.5">
          <div className="bg-portal-border/60 h-9 w-16 flex-shrink-0 animate-pulse rounded-md" />
          <div className="min-w-0 flex-1">
            <div
              className="bg-portal-border/60 mb-1.5 h-2.5 animate-pulse rounded"
              style={{ width: `${60 + ((i * 13) % 30)}%` }}
            />
            <div className="bg-portal-border/40 h-2 w-2/5 animate-pulse rounded" />
          </div>
        </div>
      ))}
    </>
  );
}

/** Dims a picker's list while the next page loads. */
export function pickerBodyClass(picker: LibraryPicker<unknown>): string {
  return picker.loading && picker.data
    ? "pointer-events-none opacity-45 transition-opacity duration-150 motion-reduce:transition-none"
    : "transition-opacity duration-150 motion-reduce:transition-none";
}

/** The sliding busy bar along a picker header's bottom edge. */
export function PickerBusyBar({ picker }: { picker: LibraryPicker<unknown> }) {
  return picker.loading && picker.data ? (
    <div className="list-busy-bar" aria-hidden="true" />
  ) : null;
}
