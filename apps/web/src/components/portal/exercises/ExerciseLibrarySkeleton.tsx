import { ListToolbarSkeleton } from "@/src/components/portal/ui/ListToolbar";
import { PaginationFooterSkeleton } from "@/src/components/portal/ui/Pagination";
import { TableSkeleton } from "@/src/components/portal/ui/TableSkeleton";

/**
 * Loading placeholder for the exercise library — the filter/manage toolbar plus
 * the exercise table. Mirrors `ExerciseLibraryShell`'s `LibraryToolbar` +
 * `ExerciseTable` layout so nothing shifts when the real content swaps in.
 */
export function ExerciseLibrarySkeleton() {
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListToolbarSkeleton>
        <div className="bg-portal-border/50 h-9 w-40 animate-pulse rounded-lg" />
        <div className="bg-portal-border/40 h-9 w-44 animate-pulse rounded-lg" />
        <div className="bg-portal-border/40 h-9 w-36 animate-pulse rounded-lg" />
        <div className="bg-portal-border/40 h-9 w-40 animate-pulse rounded-lg" />
      </ListToolbarSkeleton>
      <div className="flex-1 overflow-y-auto px-7 py-2">
        <TableSkeleton
          columns={["Exercise", "Categories", "Unit types", "Created"]}
        />
      </div>
      <PaginationFooterSkeleton />
    </div>
  );
}
