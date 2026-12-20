"use client";

import type { Page } from "@/src/lib/pagination";
import type { PackageRow, PackageSummary } from "@hooper/db";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PackageIcon } from "../ui/icons";
import { ListToolbar } from "../ui/ListToolbar";
import { PortalButton } from "../ui/PortalButton";
import { useOptimisticList } from "../ui/useOptimisticList";
import { PagedListArea, usePagedList } from "../ui/usePagedList";
import {
  PackageCreateModal,
  type PackageCreateFormData,
} from "./PackageCreateModal";
import { PackagesTable } from "./PackagesTable";

type ActionResult<T = undefined> = { ok: boolean; error?: string; data?: T };

function EmptyState({
  hasSearch,
  onCreateClick,
}: {
  hasSearch: boolean;
  onCreateClick: () => void;
}) {
  if (hasSearch) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 py-20 text-center">
        <p className="text-portal-text1 font-semibold">
          No packages match your search
        </p>
        <p className="text-portal-text3 text-sm">Try a different search</p>
      </div>
    );
  }
  return (
    <div className="text-portal-text3 flex h-full flex-col items-center justify-center gap-4 py-20">
      <PackageIcon size={36} />
      <div className="text-center">
        <p className="text-portal-text1 font-semibold">No packages yet</p>
        <p className="mt-1 text-sm">
          Bundle programs and coaches into something athletes can buy.
        </p>
      </div>
      <PortalButton variant="primary" onClick={onCreateClick}>
        Create package
      </PortalButton>
    </div>
  );
}

export function PackagesListShell({
  page,
  q,
  createAction,
  checkSlugAction,
}: {
  page: Page<PackageSummary>;
  /** The committed search the page was fetched with. */
  q: string;
  createAction: (
    data: PackageCreateFormData,
  ) => Promise<ActionResult<PackageRow>>;
  checkSlugAction: (slug: string) => Promise<string | null>;
}) {
  const router = useRouter();
  const { items: localPackages, mutate } = useOptimisticList(page.rows);
  const list = usePagedList({ page: page.page, q });
  const [createOpen, setCreateOpen] = useState(false);

  async function handleCreate(
    data: PackageCreateFormData,
  ): Promise<ActionResult> {
    const result = await mutate<PackageRow>(
      (prev) => prev,
      () => createAction(data),
      (prev, row) => [
        { ...row, programs: [], coaches: [], activeBuyers: 0 },
        ...prev,
      ],
    );
    if (!result.ok || !result.data) {
      return { ok: false, error: result.error };
    }
    // Straight to the new package so programs and coaches can be added.
    router.push(`/packages/${result.data.slug}`);
    return { ok: true };
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search packages…"
        onCreate={() => setCreateOpen(true)}
        busy={list.isPending}
      />

      <PagedListArea
        list={list}
        page={page}
        shownCount={localPackages.length}
        noun="packages"
        q={q}>
        {localPackages.length === 0 ? (
          <EmptyState
            hasSearch={!!q}
            onCreateClick={() => setCreateOpen(true)}
          />
        ) : (
          <PackagesTable packages={localPackages} />
        )}
      </PagedListArea>

      {createOpen && (
        <PackageCreateModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
          checkSlug={checkSlugAction}
        />
      )}
    </div>
  );
}
