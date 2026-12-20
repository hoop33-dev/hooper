"use client";

import type { Page } from "@/src/lib/pagination";
import type { ExerciseOption } from "@/src/services/exercise.service";
import type {
  ExerciseCategoryRow,
  ExerciseStyleRow,
  ExerciseVideoSource,
  ExerciseWithDetails,
  UnitTypeRow,
} from "@hooper/db";
import { AppLink } from "@hooper/shared/next";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ListToolbar } from "../ui/ListToolbar";
import { PortalButton } from "../ui/PortalButton";
import { PagedListArea, usePagedList } from "../ui/usePagedList";
import { ExerciseCard } from "./ExerciseCard";
import type { ExerciseFormData, ExerciseModalProps } from "./ExerciseModal";
import { ExerciseModal } from "./ExerciseModal";

type ActionResult = { ok: boolean; error?: string; id?: string };

interface ExerciseLibraryShellProps {
  page: Page<ExerciseWithDetails>;
  /** The committed search and category the page was fetched with. */
  q: string;
  categoryId: string;
  /** The `/exercises/[id]` deep link's exercise — looked up on its own, as
   * it may not be on the current page. */
  editExercise: ExerciseWithDetails | null;
  /** Every base exercise, for the modal's "variant of" picker. */
  baseExerciseOptions: ExerciseOption[];
  loadError: string | null;
  categories: ExerciseCategoryRow[];
  styles: ExerciseStyleRow[];
  unitTypes: UnitTypeRow[];
  profileId: string;
  createAction: (data: ExerciseFormData) => Promise<ActionResult>;
  updateAction: (id: string, data: ExerciseFormData) => Promise<ActionResult>;
  deleteAction: (id: string) => Promise<ActionResult>;
  updateVideoUrlAction: (
    id: string,
    videoUrl: string,
    videoSource: ExerciseVideoSource,
    thumbnailUrl?: string | null,
  ) => Promise<ActionResult>;
  replacePhotosAction: ExerciseModalProps["replacePhotosAction"];
  createCategoryAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: ExerciseCategoryRow; error?: string }>;
  createStyleAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: ExerciseStyleRow; error?: string }>;
  createUnitTypeAction?: (input: {
    name: string;
    created_by: string;
  }) => Promise<{ ok: boolean; data?: UnitTypeRow; error?: string }>;
}

function sortedHierarchical(
  cats: ExerciseCategoryRow[],
  parentId: string | null = null,
  depth = 0,
): { cat: ExerciseCategoryRow; depth: number }[] {
  return cats
    .filter((c) => (c.parent_id ?? null) === parentId)
    .sort((a, b) => a.position - b.position)
    .flatMap((c) => [
      { cat: c, depth },
      ...sortedHierarchical(cats, c.id, depth + 1),
    ]);
}

function CategoryFilterDropdown({
  categories,
  selected,
  onChange,
}: {
  categories: ExerciseCategoryRow[];
  selected: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const items = sortedHierarchical(categories);
  const selectedName = categories.find((c) => c.id === selected)?.name;

  useEffect(() => {
    function onOutsideClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, []);

  function choose(id: string) {
    onChange(id);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="border-portal-border bg-portal-card text-portal-text1 hover:bg-portal-border/50 flex h-9 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition">
        <svg
          className="text-portal-text2 h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7h18M3 12h18M3 17h10"
          />
        </svg>
        {selectedName ?? "All categories"}
        <svg
          className="text-portal-text3 h-3.5 w-3.5"
          viewBox="0 0 20 20"
          fill="currentColor">
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div className="border-portal-border bg-portal-card absolute top-full left-0 z-50 mt-1 max-h-72 w-56 overflow-y-auto rounded-xl border py-1.5 shadow-lg">
          <DropdownItem active={selected === ""} onClick={() => choose("")}>
            All categories
          </DropdownItem>
          {items.map(({ cat, depth }) => (
            <DropdownItem
              key={cat.id}
              active={selected === cat.id}
              depth={depth}
              onClick={() => choose(cat.id)}>
              {cat.name}
            </DropdownItem>
          ))}
        </div>
      )}
    </div>
  );
}

function DropdownItem({
  active,
  depth = 0,
  onClick,
  children,
}: {
  active: boolean;
  depth?: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ paddingLeft: `${1 + depth * 1}rem` }}
      className={`block w-full py-1.5 pr-4 text-left text-sm transition ${
        active
          ? "bg-portal-orange-soft text-portal-orange font-semibold"
          : "text-portal-text1 hover:bg-portal-border/50"
      }`}>
      {children}
    </button>
  );
}

function LibraryToolbar({
  categories,
  categoryFilter,
  onCategoryChange,
  search,
  onSearchChange,
  onCreateClick,
  busy,
}: {
  categories: ExerciseCategoryRow[];
  categoryFilter: string;
  onCategoryChange: (id: string) => void;
  search: string;
  onSearchChange: (v: string) => void;
  onCreateClick: () => void;
  busy: boolean;
}) {
  return (
    <ListToolbar
      search={search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Search exercises…"
      onCreate={onCreateClick}
      busy={busy}>
      <CategoryFilterDropdown
        categories={categories}
        selected={categoryFilter}
        onChange={onCategoryChange}
      />
      <AppLink
        href="/exercises/categories"
        className="border-portal-border bg-portal-card text-portal-text1 hover:bg-portal-border/50 inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition">
        <svg
          className="text-portal-text2 h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7h18M3 12h18M3 17h10"
          />
        </svg>
        Manage categories
      </AppLink>
      <AppLink
        href="/exercises/styles"
        className="border-portal-border bg-portal-card text-portal-text1 hover:bg-portal-border/50 inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition">
        <svg
          className="text-portal-text2 h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
          />
        </svg>
        Manage styles
      </AppLink>
      <AppLink
        href="/exercises/unit-types"
        className="border-portal-border bg-portal-card text-portal-text1 hover:bg-portal-border/50 inline-flex h-9 flex-shrink-0 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition">
        <svg
          className="text-portal-text2 h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 7h6m-6 5h6m-6 5h6M5 7h.01M5 12h.01M5 17h.01"
          />
        </svg>
        Manage unit types
      </AppLink>
    </ListToolbar>
  );
}

/** Owns the create/edit modal's open state, extracted out of
 * ExerciseLibraryShell so the component itself stays under the lint's
 * max-lines-per-function limit. */
function useExerciseLibraryModal(exercises: ExerciseWithDetails[]) {
  const router = useRouter();
  const pathname = usePathname();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] =
    useState<ExerciseWithDetails | null>(null);
  const [isPending, startTransition] = useTransition();

  // The URL tracks the open edit modal (/exercises/[id]) via shallow
  // history updates — a router.push would swap route segments and remount
  // the whole library behind its loading skeleton. Syncing from the
  // pathname also covers the initial deep link and browser back/forward.
  const pathExerciseId = pathname.match(/^\/exercises\/([^/]+)$/)?.[1];
  useEffect(() => {
    const exercise = pathExerciseId
      ? exercises.find((ex) => ex.id === pathExerciseId)
      : undefined;
    if (exercise) {
      setEditingExercise(exercise);
      setModalOpen(true);
    } else {
      setEditingExercise((current) => {
        if (current) setModalOpen(false);
        return null;
      });
    }
  }, [pathExerciseId, exercises]);

  function openCreate() {
    setEditingExercise(null);
    setModalOpen(true);
  }
  // The list's page / search / category ride along in the query string, so
  // closing the modal lands back on the same page of results.
  function openEdit(exercise: ExerciseWithDetails) {
    setEditingExercise(exercise);
    setModalOpen(true);
    window.history.pushState(
      null,
      "",
      `/exercises/${exercise.id}${window.location.search}`,
    );
  }
  function closeModal() {
    const wasEditing = editingExercise !== null;
    setModalOpen(false);
    setEditingExercise(null);
    if (wasEditing) {
      window.history.pushState(null, "", `/exercises${window.location.search}`);
    }
  }
  function handleSaved() {
    closeModal();
    startTransition(() => {
      router.refresh();
    });
  }

  return {
    modalOpen,
    editingExercise,
    isPending,
    openCreate,
    openEdit,
    closeModal,
    handleSaved,
  };
}

/** The page's exercises, their variants and the deep-linked exercise — every
 * exercise whose edit modal the URL can point at. */
function modalLookup(
  rows: ExerciseWithDetails[],
  editExercise: ExerciseWithDetails | null,
): ExerciseWithDetails[] {
  const all = rows.flatMap((ex) => [ex, ...ex.variants]);
  return editExercise ? [editExercise, ...all] : all;
}

export function ExerciseLibraryShell({
  page,
  q,
  categoryId,
  editExercise,
  baseExerciseOptions,
  loadError,
  categories,
  styles,
  unitTypes,
  profileId,
  createAction,
  updateAction,
  deleteAction,
  updateVideoUrlAction,
  replacePhotosAction,
  createCategoryAction,
  createStyleAction,
  createUnitTypeAction,
}: ExerciseLibraryShellProps) {
  const list = usePagedList({ page: page.page, q });
  const lookup = useMemo(
    () => modalLookup(page.rows, editExercise),
    [page.rows, editExercise],
  );
  const modal = useExerciseLibraryModal(lookup);

  const baseExercises = baseExerciseOptions.filter(
    (ex) => ex.id !== modal.editingExercise?.id,
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <LibraryToolbar
        categories={categories}
        categoryFilter={categoryId}
        onCategoryChange={(id) => list.setFilter("category", id)}
        search={list.search}
        onSearchChange={list.setSearch}
        onCreateClick={modal.openCreate}
        busy={list.isPending}
      />

      {loadError && (
        <div className="border-b border-red-200 bg-red-50 px-7 py-2 text-xs text-red-600">
          Couldn&apos;t load exercises: {loadError}
        </div>
      )}
      {modal.isPending && (
        <div className="text-portal-text3 border-portal-border border-b px-4 py-1.5 text-xs">
          Refreshing…
        </div>
      )}

      <PagedListArea
        list={list}
        page={page}
        noun="exercises"
        q={q}
        className="">
        {page.rows.length === 0 ? (
          <EmptyState
            hasFilters={!!(q || categoryId)}
            onCreateClick={modal.openCreate}
          />
        ) : (
          <ExerciseTable exercises={page.rows} onEdit={modal.openEdit} />
        )}
      </PagedListArea>

      {modal.modalOpen && (
        <ExerciseModal
          mode={modal.editingExercise ? "edit" : "create"}
          exercise={modal.editingExercise ?? undefined}
          categories={categories}
          styles={styles}
          unitTypes={unitTypes}
          baseExercises={baseExercises}
          profileId={profileId}
          onSave={modal.handleSaved}
          onClose={modal.closeModal}
          onDelete={modal.handleSaved}
          createAction={createAction}
          updateAction={updateAction}
          deleteAction={deleteAction}
          updateVideoUrlAction={updateVideoUrlAction}
          replacePhotosAction={replacePhotosAction}
          createCategoryAction={createCategoryAction}
          createStyleAction={createStyleAction}
          createUnitTypeAction={createUnitTypeAction}
        />
      )}
    </div>
  );
}

function ExerciseTable({
  exercises,
  onEdit,
}: {
  exercises: ExerciseWithDetails[];
  onEdit: (exercise: ExerciseWithDetails) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="px-7 py-2">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-portal-border border-b">
            {["Exercise", "Categories", "Unit types", "Created"].map((h) => (
              <th
                key={h}
                className="text-portal-text3 pt-4 pr-4 pb-3 text-left text-[11px] font-semibold tracking-widest uppercase">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {/* Rows arrive in rank order. A variant only appears as its own
              row when a search matched it but not its base (the server
              leaves it out otherwise), so it's shown standalone. */}
          {exercises.map((exercise) =>
            exercise.parent_id ? (
              <ExerciseCard
                key={exercise.id}
                exercise={exercise}
                onEdit={onEdit}
              />
            ) : (
              <ExerciseGroupRows
                key={exercise.id}
                exercise={exercise}
                expanded={expanded.has(exercise.id)}
                onToggleExpand={() => toggleExpand(exercise.id)}
                onEdit={onEdit}
              />
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function ExerciseGroupRows({
  exercise,
  expanded,
  onToggleExpand,
  onEdit,
}: {
  exercise: ExerciseWithDetails;
  expanded: boolean;
  onToggleExpand: () => void;
  onEdit: (exercise: ExerciseWithDetails) => void;
}) {
  const hasVariants = exercise.variants.length > 0;
  return (
    <>
      <ExerciseCard
        exercise={exercise}
        onEdit={onEdit}
        expanded={expanded}
        onToggleExpand={hasVariants ? onToggleExpand : undefined}
      />
      {expanded &&
        exercise.variants.map((variant) => (
          <ExerciseCard
            key={variant.id}
            exercise={variant}
            onEdit={onEdit}
            indent
          />
        ))}
    </>
  );
}

function EmptyState({
  hasFilters,
  onCreateClick,
}: {
  hasFilters: boolean;
  onCreateClick: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 py-20">
      <div className="bg-portal-border flex h-16 w-16 items-center justify-center rounded-2xl">
        <svg
          className="text-portal-text3 h-8 w-8"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 5v14M18 5v14M2 9h4v6H2zM18 9h4v6h-4zM6 12h12"
          />
        </svg>
      </div>
      <div className="text-center">
        <p className="text-portal-text1 font-semibold">
          {hasFilters ? "No exercises match your search" : "No exercises yet"}
        </p>
        <p className="text-portal-text3 mt-1 text-sm">
          {hasFilters
            ? "Try a different search or category filter"
            : "Create your first exercise to get started"}
        </p>
      </div>
      {!hasFilters && (
        <PortalButton variant="primary" onClick={onCreateClick}>
          Create
        </PortalButton>
      )}
    </div>
  );
}
