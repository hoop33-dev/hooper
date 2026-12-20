"use client";

import type { Page } from "@/src/lib/pagination";
import type { FormRow, FormSummary } from "@hooper/db";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListToolbar } from "../ui/ListToolbar";
import { PageHeader } from "../ui/PageHeader";
import { PortalButton } from "../ui/PortalButton";
import { useToast } from "../ui/Toast";
import { useOptimisticList } from "../ui/useOptimisticList";
import { PagedListArea, usePagedList } from "../ui/usePagedList";
import { FormCreateModal, type FormCreateFormData } from "./FormCreateModal";
import { FormEditDrawer, type FormEditFormData } from "./FormEditDrawer";
import { FormsTable } from "./FormsTable";

type ActionResult<T = undefined> = { ok: boolean; error?: string; data?: T };

interface FormsListShellProps {
  page: Page<FormSummary>;
  /** The committed search the page was fetched with. */
  q: string;
  /** Opens the create modal on mount — set from the `?create=1` deep link
   * the dashboard's "Create form" button uses. */
  initialCreateOpen?: boolean;
  createAction: (data: FormCreateFormData) => Promise<ActionResult<FormRow>>;
  updateAction: (
    id: string,
    data: FormEditFormData,
  ) => Promise<ActionResult<FormRow>>;
  deleteAction: (id: string) => Promise<ActionResult>;
}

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
          No forms match your search
        </p>
        <p className="text-portal-text3 text-sm">Try a different search</p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-20">
      <div className="text-center">
        <p className="text-portal-text1 font-semibold">No forms yet</p>
        <p className="text-portal-text3 mt-1 text-sm">
          Create a check-in form to collect info from athletes before a workout
        </p>
      </div>
      <PortalButton variant="primary" onClick={onCreateClick}>
        Create form
      </PortalButton>
    </div>
  );
}

export function FormsListShell({
  page,
  q,
  initialCreateOpen = false,
  createAction,
  updateAction,
  deleteAction,
}: FormsListShellProps) {
  const router = useRouter();
  const { showError } = useToast();
  const { items: localForms, mutate } = useOptimisticList(page.rows);
  const list = usePagedList({ page: page.page, q });
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [editing, setEditing] = useState<FormSummary | null>(null);

  async function handleCreate(data: FormCreateFormData) {
    const result = await createAction(data);
    if (result.ok && result.data) {
      router.push(`/forms/${result.data.id}`);
      return true;
    }
    showError(result.error ?? "Failed to create form.");
    return false;
  }

  async function handleSave(data: FormEditFormData) {
    if (!editing) return;
    const id = editing.id;
    const result = await mutate<FormRow>(
      (prev) =>
        prev.map((f) =>
          f.id === id
            ? { ...f, name: data.name, description: data.description ?? null }
            : f,
        ),
      () => updateAction(id, data),
      (prev, row) => prev.map((f) => (f.id === row.id ? { ...f, ...row } : f)),
    );
    if (result.ok) setEditing(null);
    else showError(result.error ?? "Failed to save changes.");
  }

  async function handleDelete() {
    if (!editing) return;
    const id = editing.id;
    setEditing(null);
    const result = await mutate(
      (prev) => prev.filter((f) => f.id !== id),
      () => deleteAction(id),
    );
    if (!result.ok) showError(result.error ?? "Failed to delete form.");
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Forms"
        subtitle="Build check-in forms athletes fill out before a workout"
      />
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search forms…"
        onCreate={() => setCreateOpen(true)}
        busy={list.isPending}
      />

      <PagedListArea
        list={list}
        page={page}
        shownCount={localForms.length}
        noun="forms"
        q={q}>
        {localForms.length === 0 ? (
          <EmptyState
            hasSearch={!!q}
            onCreateClick={() => setCreateOpen(true)}
          />
        ) : (
          <FormsTable forms={localForms} onEdit={setEditing} />
        )}
      </PagedListArea>

      {createOpen && (
        <FormCreateModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      )}
      {editing && (
        <FormEditDrawer
          form={editing}
          onClose={() => setEditing(null)}
          onSave={handleSave}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}
