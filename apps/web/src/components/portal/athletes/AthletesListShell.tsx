"use client";

import type { Page } from "@/src/lib/pagination";
import type { AthleteSummary } from "@hooper/db";
import { ListToolbar } from "../ui/ListToolbar";
import { PagedListArea, usePagedList } from "../ui/usePagedList";
import { AthletesTable } from "./AthletesTable";

interface AthletesListShellProps {
  page: Page<AthleteSummary>;
  /** The committed search the page was fetched with. */
  q: string;
}

function EmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 py-20 text-center">
      <p className="text-portal-text1 font-semibold">
        {hasSearch ? "No athletes match your search" : "No athletes yet"}
      </p>
      <p className="text-portal-text3 text-sm">
        {hasSearch
          ? "Try a different search"
          : "Athletes will appear here once they sign up in the app"}
      </p>
    </div>
  );
}

export function AthletesListShell({ page, q }: AthletesListShellProps) {
  const list = usePagedList({ page: page.page, q });

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search athletes…"
        busy={list.isPending}
      />
      <PagedListArea
        list={list}
        page={page}
        noun="athletes"
        q={q}
        className="px-7 py-4">
        {page.rows.length === 0 ? (
          <EmptyState hasSearch={!!q} />
        ) : (
          <AthletesTable athletes={page.rows} />
        )}
      </PagedListArea>
    </div>
  );
}
