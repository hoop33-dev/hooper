import { AthletesListShell } from "@/src/components/portal/athletes/AthletesListShell";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { listAthletesPage } from "@/src/services/athlete.service";
import { redirect } from "next/navigation";

export default async function AthletesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const params = parseListParams(sp);
  const result = await listAthletesPage(params);
  const page = result.ok
    ? result.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/athletes", sp, page);
  if (outOfRange) redirect(outOfRange);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Athletes"
        subtitle="Browse athletes and manage their program assignments"
      />
      {!result.ok && (
        <div className="border-b border-red-200 bg-red-50 px-7 py-2 text-xs text-red-600">
          Couldn&apos;t load athletes: {result.error}
        </div>
      )}
      <AthletesListShell page={page} q={params.q} />
    </div>
  );
}
