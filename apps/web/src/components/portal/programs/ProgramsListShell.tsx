"use client";

import type { Page } from "@/src/lib/pagination";
import type { ProgramStatusFilter } from "@/src/services/program.service";
import type { ProgramRow, ProgramSummary } from "@hooper/db";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ListToolbar } from "../ui/ListToolbar";
import { PortalButton } from "../ui/PortalButton";
import { useToast } from "../ui/Toast";
import { useOptimisticList } from "../ui/useOptimisticList";
import { PagedListArea, usePagedList } from "../ui/usePagedList";
import {
  ProgramCreateModal,
  type ProgramCreateFormData,
} from "./ProgramCreateModal";
import {
  ProgramEditDrawer,
  type ProgramEditFormData,
} from "./ProgramEditDrawer";
import { ProgramsTable } from "./ProgramsTable";

type ActionResult<T = undefined> = { ok: boolean; error?: string; data?: T };

type FormOption = { id: string; name: string };

interface ProgramsListShellProps {
  page: Page<ProgramSummary>;
  /** The committed search and status filter the page was fetched with. */
  q: string;
  status: ProgramStatusFilter;
  forms: FormOption[];
  /** Opens the create modal on mount — set from the `?create=1` deep link
   * the dashboard's "Create program" button uses. */
  initialCreateOpen?: boolean;
  createAction: (
    data: ProgramCreateFormData,
  ) => Promise<ActionResult<ProgramRow>>;
  updateAction: (
    id: string,
    data: ProgramEditFormData,
  ) => Promise<ActionResult<ProgramRow>>;
  deleteAction: (id: string) => Promise<ActionResult>;
  publishAction: (id: string) => Promise<ActionResult<ProgramRow>>;
  attachFormAction: (
    programId: string,
    formId: string | null,
  ) => Promise<ActionResult<ProgramRow>>;
}

const STATUS_FILTERS: { label: string; value: ProgramStatusFilter }[] = [
  { label: "All", value: "" },
  { label: "Draft", value: "draft" },
  { label: "Active", value: "active" },
];

function FilterPills({
  filter,
  onChange,
}: {
  filter: ProgramStatusFilter;
  onChange: (f: ProgramStatusFilter) => void;
}) {
  return (
    <div className="border-portal-border bg-portal-bg flex gap-0.5 rounded-lg border p-0.5">
      {STATUS_FILTERS.map((f) => (
        <button
          key={f.label}
          type="button"
          aria-pressed={filter === f.value}
          onClick={() => onChange(f.value)}
          className={`rounded-md px-3.5 py-1 text-xs font-semibold transition ${
            filter === f.value
              ? "border-portal-border bg-portal-card text-portal-text1 border"
              : "text-portal-text3"
          }`}>
          {f.label}
        </button>
      ))}
    </div>
  );
}

function EmptyState({
  hasFilters,
  onCreateClick,
}: {
  hasFilters: boolean;
  onCreateClick: () => void;
}) {
  if (hasFilters) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 py-20 text-center">
        <p className="text-portal-text1 font-semibold">
          No programs match your search
        </p>
        <p className="text-portal-text3 text-sm">
          Try a different search or status filter
        </p>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-20">
      <div className="text-center">
        <p className="text-portal-text1 font-semibold">No programs yet</p>
        <p className="text-portal-text3 mt-1 text-sm">
          Create your first training program to get started
        </p>
      </div>
      <PortalButton variant="primary" onClick={onCreateClick}>
        Create program
      </PortalButton>
    </div>
  );
}

type ProgramListMutations = Pick<
  ProgramsListShellProps,
  | "createAction"
  | "updateAction"
  | "deleteAction"
  | "publishAction"
  | "attachFormAction"
>;

/** Owns the optimistic program list plus the create-modal / edit-drawer
 * state, so every mutation patches the table immediately and only closes its
 * modal once the action resolves (see router-refresh-modal-gap). Creating a
 * program navigates straight into it instead. */
function useProgramListActions(
  programs: ProgramSummary[],
  actions: ProgramListMutations,
  initialCreateOpen: boolean,
) {
  const router = useRouter();
  const { showError } = useToast();
  const { items, mutate } = useOptimisticList(programs);
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [editing, setEditing] = useState<ProgramSummary | null>(null);

  const patchRow = (prev: ProgramSummary[], row: ProgramRow) =>
    prev.map((p) => (p.id === row.id ? { ...p, ...row } : p));

  async function handleCreate(data: ProgramCreateFormData) {
    const result = await actions.createAction(data);
    if (result.ok && result.data) {
      router.push(`/programs/${result.data.id}`);
      return true;
    }
    showError(result.error ?? "Failed to create program.");
    return false;
  }

  async function handleSave(data: ProgramEditFormData) {
    if (!editing) return;
    const id = editing.id;
    const result = await mutate<ProgramRow>(
      (prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                name: data.name,
                description: data.description ?? null,
                notes: data.notes ?? null,
              }
            : p,
        ),
      () => actions.updateAction(id, data),
      patchRow,
    );
    if (result.ok) setEditing(null);
    else showError(result.error ?? "Failed to save changes.");
  }

  async function handlePublish() {
    if (!editing) return;
    const id = editing.id;
    setEditing(null);
    const result = await mutate<ProgramRow>(
      (prev) => prev.map((p) => (p.id === id ? { ...p, status: "active" } : p)),
      () => actions.publishAction(id),
      patchRow,
    );
    if (!result.ok) showError(result.error ?? "Failed to publish program.");
  }

  async function handleDelete() {
    if (!editing) return;
    const id = editing.id;
    setEditing(null);
    const result = await mutate(
      (prev) => prev.filter((p) => p.id !== id),
      () => actions.deleteAction(id),
    );
    if (!result.ok) showError(result.error ?? "Failed to delete program.");
  }

  async function handleAttachForm(formId: string | null) {
    if (!editing) return;
    const id = editing.id;
    const result = await mutate<ProgramRow>(
      (prev) => prev.map((p) => (p.id === id ? { ...p, form_id: formId } : p)),
      () => actions.attachFormAction(id, formId),
      patchRow,
    );
    if (result.ok && result.data) {
      const row = result.data;
      setEditing((cur) => (cur ? { ...cur, form_id: row.form_id } : cur));
    } else if (!result.ok) {
      showError(result.error ?? "Failed to update form.");
    }
  }

  return {
    programs: items,
    createOpen,
    setCreateOpen,
    editing,
    setEditing,
    handleCreate,
    handleSave,
    handlePublish,
    handleDelete,
    handleAttachForm,
  };
}

export function ProgramsListShell({
  page,
  q,
  status,
  forms,
  initialCreateOpen = false,
  createAction,
  updateAction,
  deleteAction,
  publishAction,
  attachFormAction,
}: ProgramsListShellProps) {
  const {
    programs: localPrograms,
    createOpen,
    setCreateOpen,
    editing,
    setEditing,
    handleCreate,
    handleSave,
    handlePublish,
    handleDelete,
    handleAttachForm,
  } = useProgramListActions(
    page.rows,
    {
      createAction,
      updateAction,
      deleteAction,
      publishAction,
      attachFormAction,
    },
    initialCreateOpen,
  );
  const list = usePagedList({ page: page.page, q });
  // A program published from the Draft view leaves it straight away.
  const visible = status
    ? localPrograms.filter((p) => p.status === status)
    : localPrograms;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        searchPlaceholder="Search programs…"
        onCreate={() => setCreateOpen(true)}
        busy={list.isPending}>
        <FilterPills
          filter={status}
          onChange={(f) => list.setFilter("status", f)}
        />
      </ListToolbar>

      <PagedListArea
        list={list}
        page={page}
        shownCount={visible.length}
        noun="programs"
        q={q}>
        {visible.length === 0 ? (
          <EmptyState
            hasFilters={!!(q || status)}
            onCreateClick={() => setCreateOpen(true)}
          />
        ) : (
          <ProgramsTable programs={visible} onEdit={setEditing} />
        )}
      </PagedListArea>

      {createOpen && (
        <ProgramCreateModal
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      )}
      {editing && (
        <ProgramEditDrawer
          program={editing}
          forms={forms}
          onClose={() => setEditing(null)}
          onSave={handleSave}
          onPublish={handlePublish}
          onDelete={handleDelete}
          onAttachForm={handleAttachForm}
        />
      )}
    </div>
  );
}
